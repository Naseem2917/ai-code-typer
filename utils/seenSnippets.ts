import { ContentType, PracticeMode, SnippetLength, SnippetLevel } from '../types';
import { safeSetStorageItem } from '../services/dataService';

const STORAGE_KEY = 'seenSnippetIds';
const MAX_IDS_PER_COMBO = 100;
const MAX_COMBOS = 50;

export interface SeenBucket {
  /** Snippet IDs ordered strictly oldest -> newest */
  served: string[];
  /** Subset of IDs the user actually started practicing (>=15% or completed) */
  practiced: string[];
  updatedAt: number;
}

type SeenStore = Record<string, SeenBucket>;

/**
 * Builds the canonical combo_key shared across frontend prefetching,
 * guest localStorage tracking, and Phase 2 Cloudflare D1 queries.
 *
 * - Code:    code|{languageId}|{length}|{level}|
 * - General: general||{length}|{level}|{sortedContentTypes}
 */
export const buildComboKey = (params: {
  mode: PracticeMode;
  languageId?: string;
  length: SnippetLength;
  level: SnippetLevel;
  contentTypes?: ContentType[];
}): string => {
  const { mode, languageId, length, level, contentTypes } = params;
  if (mode === 'general') {
    const sortedTypes = [...new Set(contentTypes && contentTypes.length > 0 ? contentTypes : ['characters'])]
      .sort()
      .join(',');
    return `general||${length}|${level}|${sortedTypes}`;
  }
  const safeLang = (languageId || 'python').trim().toLowerCase();
  return `${mode}|${safeLang}|${length}|${level}|`;
};

const readStore = (): SeenStore => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SeenStore) : {};
  } catch {
    return {};
  }
};

const writeStore = (store: SeenStore): void => {
  if (typeof window === 'undefined') return;
  const entries = Object.entries(store);
  if (entries.length > MAX_COMBOS) {
    // Evict least-recently-updated combos
    entries.sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
    const trimmed: SeenStore = {};
    for (const [k, v] of entries.slice(0, MAX_COMBOS)) {
      trimmed[k] = v;
    }
    safeSetStorageItem(STORAGE_KEY, JSON.stringify(trimmed));
    return;
  }
  safeSetStorageItem(STORAGE_KEY, JSON.stringify(store));
};

const pushUniqueRing = (list: string[], id: string, maxLen: number): string[] => {
  const filtered = list.filter(existing => existing !== id);
  filtered.push(id); // Maintain strictly oldest -> newest order
  return filtered.length > maxLen ? filtered.slice(filtered.length - maxLen) : filtered;
};

/**
 * Returns guest excludeIds ordered strictly oldest -> newest (capped at 100).
 * Fallback IDs (`fallback-...`) are ignored so they never pollute server queries.
 */
export const getGuestExcludeIds = (comboKey: string): string[] => {
  const bucket = readStore()[comboKey];
  if (!bucket || !Array.isArray(bucket.served)) return [];
  return bucket.served.filter(id => !id.startsWith('fallback-')).slice(-MAX_IDS_PER_COMBO);
};

/**
 * Records that a snippet was served to the user (oldest -> newest ring buffer).
 * Best-effort for guests (cleared if storage is wiped / Incognito).
 */
export const markSnippetServed = (comboKey: string, snippetId: string): void => {
  if (!snippetId || snippetId.startsWith('fallback-')) return;
  const store = readStore();
  const existing = store[comboKey] || { served: [], practiced: [], updatedAt: 0 };
  store[comboKey] = {
    served: pushUniqueRing(existing.served, snippetId, MAX_IDS_PER_COMBO),
    practiced: existing.practiced,
    updatedAt: Date.now(),
  };
  writeStore(store);
};

/**
 * Records that the user meaningfully practiced a snippet (>=15% or completed).
 */
export const markSnippetPracticedLocal = (comboKey: string, snippetId: string): void => {
  if (!snippetId || snippetId.startsWith('fallback-')) return;
  const store = readStore();
  const existing = store[comboKey] || { served: [], practiced: [], updatedAt: 0 };
  store[comboKey] = {
    served: pushUniqueRing(existing.served, snippetId, MAX_IDS_PER_COMBO),
    practiced: pushUniqueRing(existing.practiced, snippetId, MAX_IDS_PER_COMBO),
    updatedAt: Date.now(),
  };
  writeStore(store);
};

/**
 * Exports guest seen state for Phase 2 authenticated merge on login.
 */
export const exportGuestSeenForMerge = (): SeenStore => readStore();

export const clearSeenSnippets = (comboKey?: string): void => {
  if (typeof window === 'undefined') return;
  if (!comboKey) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  const store = readStore();
  delete store[comboKey];
  writeStore(store);
};
