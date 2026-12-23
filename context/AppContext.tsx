import React, { createContext, useState, useEffect, useCallback, ReactNode, useRef } from 'react';
import { Language, SnippetLength, SnippetLevel, FontSize, Page, PracticeStats, PracticeQueueItem, SavedContextState, PracticeMode, ContentType } from '../types';
import { SUPPORTED_LANGUAGES } from '../constants';
import {
  generateCodeSnippetResult,
  generateTargetedCodeSnippet,
  generateGeneralSnippetResult,
  generateErrorPracticeSnippet,
  mergeGuestSeenToCloud,
  reportSnippetPracticed,
  SnippetSource,
} from '../services/geminiService';
import { getFallbackCodeSnippet, getFallbackGeneralSnippet } from '../utils/fallbackSnippets';
import { canGenerateLocally } from '../utils/localSnippetGenerator';
import { buildComboKey, markSnippetPracticedLocal, markSnippetServed } from '../utils/seenSnippets';
import { updateDailyPracticeTime, recalculateDerivedStats, getLocalDateKey, safeSetStorageItem } from '../services/dataService';
import { useAuth } from './AuthContext';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

const CUSTOM_LANGUAGE: Language = { id: 'custom', name: 'Custom', prismAlias: 'clike' };
const FONT_SIZES: FontSize[] = ['sm', 'md', 'lg', 'xl'];


const getLanguageFromExtension = (filename: string): Language => {
  const lastDotIndex = filename.lastIndexOf('.');
  if (lastDotIndex < 0) {
    return CUSTOM_LANGUAGE;
  }
  const extension = filename.substring(lastDotIndex).toLowerCase();

  const extensionMap: Record<string, Language | undefined> = {
    '.py': SUPPORTED_LANGUAGES.find(l => l.id === 'python'),
    '.js': SUPPORTED_LANGUAGES.find(l => l.id === 'javascript'),
    '.jsx': SUPPORTED_LANGUAGES.find(l => l.id === 'javascript'),
    '.ts': SUPPORTED_LANGUAGES.find(l => l.id === 'typescript'),
    '.tsx': SUPPORTED_LANGUAGES.find(l => l.id === 'typescript'),
    '.java': SUPPORTED_LANGUAGES.find(l => l.id === 'java'),
    '.cpp': SUPPORTED_LANGUAGES.find(l => l.id === 'cpp'),
    '.cc': SUPPORTED_LANGUAGES.find(l => l.id === 'cpp'),
    '.cxx': SUPPORTED_LANGUAGES.find(l => l.id === 'cpp'),
    '.h': SUPPORTED_LANGUAGES.find(l => l.id === 'cpp'),
    '.hpp': SUPPORTED_LANGUAGES.find(l => l.id === 'cpp'),
    '.go': SUPPORTED_LANGUAGES.find(l => l.id === 'go'),
    '.rs': SUPPORTED_LANGUAGES.find(l => l.id === 'rust'),
  };
  return extensionMap[extension] || CUSTOM_LANGUAGE;
};

const convertSpacesToTabs = (code: string): string => {
  return code
    .split('\n')
    .map(line => {
      const leadingSpacesMatch = line.match(/^ +/);
      if (leadingSpacesMatch) {
        const spaceCount = leadingSpacesMatch[0].length;
        if (spaceCount > 0 && spaceCount % 4 === 0) {
          const tabCount = spaceCount / 4;
          const tabs = '\t'.repeat(tabCount);
          return tabs + line.substring(spaceCount);
        }
      }
      return line;
    })
    .join('\n');
};

function safeParseJSON<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch (error) {
    console.warn(`Failed to parse localStorage key "${key}":`, error);
    return fallback;
  }
};

interface AppContextType {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  selectedLanguage: Language;
  setSelectedLanguage: (language: Language) => void;
  snippet: string;
  isLoadingSnippet: boolean;
  snippetError: string | null;
  snippetStatus: 'idle' | 'loading' | 'slow' | 'fallback';
  snippetSource: SnippetSource | null;
  loadingLabel: string;
  useFallbackNow: () => void;
  markActiveSnippetPracticed: () => void;
  fetchNewSnippet: (options?: { length?: SnippetLength, level?: SnippetLevel, mode?: PracticeMode, contentTypes?: ContentType[] }) => Promise<boolean>;
  startCustomSession: (code: string, mode?: PracticeMode) => void;
  startTargetedSession: (keys: string[], options: { length: SnippetLength, level: SnippetLevel }) => void;
  startErrorPracticeSession: () => void;
  isCustomSession: boolean;
  isMultiFileSession: boolean;
  snippetLength: SnippetLength;
  setSnippetLength: (length: SnippetLength) => void;
  snippetLevel: SnippetLevel;
  setSnippetLevel: (level: SnippetLevel) => void;
  blockOnErrorThreshold: number;
  setBlockOnErrorThreshold: (threshold: number) => void;
  fontSize: FontSize;
  increaseFontSize: () => void;
  decreaseFontSize: () => void;
  showKeyboard: boolean;
  toggleKeyboard: () => void;
  showHandGuide: boolean;
  toggleHandGuide: () => void;
  showVirtualHands: boolean;
  toggleVirtualHands: () => void;
  handAnimationEnabled: boolean;
  toggleHandAnimation: () => void;
  page: Page;
  navigateTo: (page: Page) => void;
  getPreviousPage: () => Page | null;
  isSetupModalOpen: boolean;
  openSetupModal: () => void;
  closeSetupModal: () => void;
  isInitialSetupComplete: boolean;
  setupTab: 'generate' | 'upload';
  setSetupTab: (tab: 'generate' | 'upload') => void;
  practiceHistory: PracticeStats[];
  addPracticeResult: (stats: PracticeStats) => void;
  keyErrorStats: Record<string, number>;
  keyAttemptStats: Record<string, number>;
  wpmGoal: number;
  accuracyGoal: number;
  timeGoal: number;
  dailyPracticeTime: number;
  setGoals: (wpm: number, accuracy: number, time: number) => void;
  isAccessKeyMenuVisible: boolean;
  showAccessKeyMenu: () => void;
  hideAccessKeyMenu: () => void;
  currentTargetedKeys: string[];
  setCurrentTargetedKeys: (keys: string[]) => void;
  lastPracticeAction: 'generate' | 'upload' | 'practice_same' | null;
  setLastPracticeAction: (action: 'generate' | 'upload' | 'practice_same') => void;
  setRequestFocusOnCodeCallback: (callback: (() => void) | null) => void;
  requestFocusOnCode: () => void;
  practiceQueue: PracticeQueueItem[];
  currentQueueIndex: number;
  startMultiFileSession: (files: File[]) => Promise<void>;
  loadNextSnippetInQueue: () => void;
  alertMessage: { message: string; type: 'warning' | 'info' | 'error' } | null;
  showAlert: (message: string, type: 'warning' | 'info' | 'error', duration?: number) => void;
  reloadDataFromStorage: () => void;

  practiceMode: PracticeMode;
  setPracticeMode: (mode: PracticeMode) => void;

  // Renamed to generalContentTypes for clarity
  generalContentTypes: ContentType[];
  setGeneralContentTypes: (types: ContentType[]) => void;

  sessionResetKey: number;
  handleStartFromSetup: (length: SnippetLength | null, level: SnippetLevel | null, customCode?: string | null, mode?: PracticeMode, contentTypes?: ContentType[]) => void;
  handleNextSnippet: () => void;
  handlePracticeSame: () => void;
  handleSetupNew: () => void;
  deletePracticeSession: (timestamp: number) => void;
  clearPracticeHistory: () => void;

  // Global Modal State
  isAnyModalOpen: boolean;
  registerModalOpen: () => void;
  registerModalClose: () => void;
}

export const AppContext = createContext<AppContextType | null>(null);



export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, syncStatus, userData, loading } = useAuth();

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) return savedTheme as 'light' | 'dark';
    // User Request: Default to Light mode for new users
    return 'light';
  });

  const [selectedLanguage, setSelectedLanguage] = useState<Language>(() => {
    const savedLangId = localStorage.getItem('selectedLanguage');
    // User Request: Default to Python
    return SUPPORTED_LANGUAGES.find(l => l.id === (savedLangId || 'python')) || SUPPORTED_LANGUAGES[0];
  });

  const [practiceMode, setPracticeMode] = useState<PracticeMode>(() =>
    (localStorage.getItem('practiceMode') as PracticeMode) || 'code'
  );

  // Initialize generalContentTypes from LocalStorage
  const [generalContentTypes, setGeneralContentTypes] = useState<ContentType[]>(() =>
    safeParseJSON('generalContentTypes', ['characters'])
  );

  const [snippet, setSnippet] = useState('');
  const [isLoadingSnippet, setIsLoadingSnippet] = useState(false);
  const [snippetError, setSnippetError] = useState<string | null>(null);
  const [snippetStatus, setSnippetStatus] = useState<'idle' | 'loading' | 'slow' | 'fallback'>('idle');
  const [snippetSource, setSnippetSource] = useState<SnippetSource | null>(null);
  const [loadingLabel, setLoadingLabel] = useState<string>('');
  const [isCustomSession, setIsCustomSession] = useState(false);

  // Prefetch, cancellation, circuit-breaker, and slow-wait UX refs
  const prefetchedRef = useRef<{ comboKey: string; text: string; snippetId?: string; source: SnippetSource } | null>(null);
  const prefetchAbortRef = useRef<AbortController | null>(null);
  const prefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefetchFailuresRef = useRef(0);
  const prefetchCooldownUntilRef = useRef(0);
  const activeRequestAbortRef = useRef<AbortController | null>(null);
  const activeFallbackTargetRef = useRef<{ mode: PracticeMode; languageId: string; length: SnippetLength; level: SnippetLevel; contentTypes: ContentType[] } | null>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeSnippetMetaRef = useRef<{ snippetId: string; comboKey: string; reportedPracticed: boolean } | null>(null);
  const mergedSeenUidRef = useRef<string | null>(null);

  // Merge guest localStorage seen snippet IDs into D1 once per sign-in
  useEffect(() => {
    if (!user) {
      mergedSeenUidRef.current = null;
      return;
    }
    if (mergedSeenUidRef.current === user.uid) return;
    mergedSeenUidRef.current = user.uid;
    mergeGuestSeenToCloud();
  }, [user]);

  const markActiveSnippetPracticed = useCallback(() => {
    const meta = activeSnippetMetaRef.current;
    if (!meta || meta.reportedPracticed) return;
    meta.reportedPracticed = true;
    markSnippetPracticedLocal(meta.comboKey, meta.snippetId);
    reportSnippetPracticed(meta.snippetId);
  }, []);

  const [snippetLength, setSnippetLength] = useState<SnippetLength>(() =>
    (localStorage.getItem('snippetLength') as SnippetLength) || 'short'
  );
  const [snippetLevel, setSnippetLevel] = useState<SnippetLevel>(() =>
    (localStorage.getItem('snippetLevel') as SnippetLevel) || 'easy'
  );
  const [blockOnErrorThreshold, setBlockOnErrorThreshold] = useState<number>(() => {
    const saved = localStorage.getItem('blockOnErrorThreshold');
    if (saved !== null) {
      const parsed = Number(saved);
      if (!Number.isNaN(parsed) && parsed >= 0) return parsed;
    }
    return 2;
  });

  const [fontSize, setFontSize] = useState<FontSize>(() => {
    const savedSize = localStorage.getItem('fontSize') as FontSize | null;
    // Only return saved size if it's a valid FontSize
    if (savedSize && FONT_SIZES.includes(savedSize)) {
      return savedSize;
    }
    return 'md'; // Default to medium
  });
  const [showKeyboard, setShowKeyboard] = useState(() => {
    const saved = localStorage.getItem('showKeyboard');
    if (saved !== null) return saved === 'true';
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 768; // Default to true only on desktop
    }
    return true;
  });
  const [showHandGuide, setShowHandGuide] = useState(() => {
    const saved = localStorage.getItem('showHandGuide');
    return saved !== null ? saved === 'true' : true;
  });
  const [showVirtualHands, setShowVirtualHands] = useState(() => {
    const saved = localStorage.getItem('showVirtualHands');
    if (saved !== null) return saved === 'true';
    return typeof window !== 'undefined' ? window.innerWidth >= 768 : true;
  });
  const [handAnimationEnabled, setHandAnimationEnabled] = useState(() => {
    const saved = localStorage.getItem('handAnimationEnabled');
    if (saved !== null) return saved === 'true';
    return true;
  });

  const [page, setPage] = useState<Page>('home');
  const previousPageRef = useRef<Page | null>(null);
  const [isSetupModalOpen, setIsSetupModalOpen] = useState(false);

  // Global Modal Tracking
  const [modalCount, setModalCount] = useState(0);
  const isAnyModalOpen = modalCount > 0;
  const registerModalOpen = useCallback(() => setModalCount(prev => prev + 1), []);
  const registerModalClose = useCallback(() => setModalCount(prev => Math.max(0, prev - 1)), []);



  const [practiceHistory, setPracticeHistory] = useState<PracticeStats[]>(() =>
    safeParseJSON('practiceHistory', [])
  );

  const [keyErrorStats, setKeyErrorStats] = useState<Record<string, number>>(() =>
    safeParseJSON('keyErrorStats', {})
  );

  const [keyAttemptStats, setKeyAttemptStats] = useState<Record<string, number>>(() =>
    safeParseJSON('keyAttemptStats', {})
  );

  const [wpmGoal, setWpmGoal] = useState<number>(() => parseInt(localStorage.getItem('wpmGoal') || '20', 10));
  const [accuracyGoal, setAccuracyGoal] = useState<number>(() => parseInt(localStorage.getItem('accuracyGoal') || '95', 10));
  const [timeGoal, setTimeGoal] = useState<number>(() => parseInt(localStorage.getItem('timeGoal') || '15', 10));
  const [dailyPracticeTime, setDailyPracticeTime] = useState<number>(() => {
    const today = getLocalDateKey();
    const storedDate = localStorage.getItem('dailyPracticeDate');
    if (storedDate === today) {
      return Number(localStorage.getItem('dailyPracticeTime') || '0');
    }
    // It's a new local day, so clear stored time and return 0
    safeSetStorageItem('dailyPracticeTime', '0');
    safeSetStorageItem('dailyPracticeDate', today);
    return 0;
  });

  const [isAccessKeyMenuVisible, setIsAccessKeyMenuVisible] = useState(false);
  const [currentTargetedKeys, setCurrentTargetedKeys] = useState<string[]>([]);
  const [lastPracticeAction, setLastPracticeAction] = useState<'generate' | 'upload' | 'practice_same' | null>(null);

  const [focusRequestCallback, setFocusRequestCallback] = useState<(() => void) | null>(null);

  const [setupTab, setSetupTab] = useState<'generate' | 'upload'>(
    () => (localStorage.getItem('setupTab') as 'generate' | 'upload') || 'generate'
  );

  const [practiceQueue, setPracticeQueue] = useState<PracticeQueueItem[]>([]);
  const [currentQueueIndex, setCurrentQueueIndex] = useState<number>(-1);

  const [alertMessage, setAlertMessage] = useState<{ message: string; type: 'warning' | 'info' | 'error' } | null>(null);
  const alertTimeoutRef = useRef<number | null>(null);

  const [sessionResetKey, setSessionResetKey] = useState(0);

  const showAlert = useCallback((message: string, type: 'warning' | 'info' | 'error', duration: number = 4000) => {
    if (alertTimeoutRef.current) {
      clearTimeout(alertTimeoutRef.current);
    }
    setAlertMessage({ message, type });
    alertTimeoutRef.current = window.setTimeout(() => {
      setAlertMessage(null);
    }, duration);
  }, []);

  const isInitialSetupComplete = !!snippet;

  // -------------------------------------------------------------------------
  // WRAPPER SETTERS (Event-Driven Updates)
  // Instead of useEffects, we trigger saves directly when the user changes a setting.
  // -------------------------------------------------------------------------

  const updateTheme = (newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
    localStorage.setItem('theme', newTheme);
  };
  const toggleTheme = () => updateTheme(theme === 'light' ? 'dark' : 'light');

  // Keep DOM dark class strictly synced with React theme state on mount & reloads
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const updateSelectedLanguage = (lang: Language) => {
    setSelectedLanguage(lang);
    localStorage.setItem('selectedLanguage', lang.id);
  };

  const updateSnippetLength = (length: SnippetLength) => {
    setSnippetLength(length);
    localStorage.setItem('snippetLength', length);
  };

  const updateSnippetLevel = (level: SnippetLevel) => {
    setSnippetLevel(level);
    localStorage.setItem('snippetLevel', level);
  };

  const updateBlockOnErrorThreshold = (val: number) => {
    setBlockOnErrorThreshold(val);
    localStorage.setItem('blockOnErrorThreshold', String(val));
  };

  const updateFontSize = (newSize: FontSize) => {
    setFontSize(newSize);
    localStorage.setItem('fontSize', newSize);
  }

  const increaseFontSize = () => {
    const currentIndex = FONT_SIZES.indexOf(fontSize);
    if (currentIndex < FONT_SIZES.length - 1) {
      updateFontSize(FONT_SIZES[currentIndex + 1]);
    }
  };

  const decreaseFontSize = () => {
    const currentIndex = FONT_SIZES.indexOf(fontSize);
    if (currentIndex > 0) {
      updateFontSize(FONT_SIZES[currentIndex - 1]);
    }
  };

  const updateShowKeyboard = (show: boolean) => {
    setShowKeyboard(show);
    localStorage.setItem('showKeyboard', String(show));
  }
  const toggleKeyboard = () => updateShowKeyboard(!showKeyboard);

  const updateShowHandGuide = (show: boolean) => {
    setShowHandGuide(show);
    localStorage.setItem('showHandGuide', String(show));
  }
  const toggleHandGuide = () => updateShowHandGuide(!showHandGuide);

  const toggleVirtualHands = () => {
    setShowVirtualHands((prev) => {
      const next = !prev;
      localStorage.setItem('showVirtualHands', String(next));
      return next;
    });
  };

  const toggleHandAnimation = () => {
    setHandAnimationEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('handAnimationEnabled', String(next));
      return next;
    });
  };


  const updateSetupTab = (tab: 'generate' | 'upload') => {
    setSetupTab(tab);
    localStorage.setItem('setupTab', tab);
  }

  const updatePracticeMode = (mode: PracticeMode) => {
    setPracticeMode(mode);
    localStorage.setItem('practiceMode', mode);
  }

  const updateGeneralContentTypes = (types: ContentType[]) => {
    setGeneralContentTypes(types);
    localStorage.setItem('generalContentTypes', JSON.stringify(types));
  }

  // NOTE: setGoals is already a wrapper, just needs to be updated.
  const setGoals = (wpm: number, accuracy: number, time: number) => {
    setWpmGoal(wpm);
    setAccuracyGoal(accuracy);
    setTimeGoal(time);
    localStorage.setItem('wpmGoal', String(wpm));
    localStorage.setItem('accuracyGoal', String(accuracy));
    localStorage.setItem('timeGoal', String(time));
  };

  // -------------------------------------------------------------------------
  // HYDRATION: When sync completes, if AuthContext downloaded data to localStorage, pick it up.
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (syncStatus === 'synced') {
      const localHistoryJSON = localStorage.getItem('practiceHistory');
      if (localHistoryJSON) {
        console.log("Sync complete. Hydrating from local storage.");
        try {
          const hydratedHistory = JSON.parse(localHistoryJSON);
          if (Array.isArray(hydratedHistory) && hydratedHistory.length > 0) {
            setPracticeHistory(hydratedHistory);
            // Recalculate stats
            const { keyErrorStats, keyAttemptStats } = recalculateDerivedStats(hydratedHistory);
            setKeyErrorStats(keyErrorStats);
            setKeyAttemptStats(keyAttemptStats);
          }
        } catch (e) {
          console.error("Failed to hydrate", e);
        }
      }
    }
  }, [syncStatus]);

  // Real-time Update from AuthContext (Cloud -> Local)
  useEffect(() => {
    if (userData) {
      // 1. Update History
      if (userData.history) {
        setPracticeHistory(userData.history);
        const { keyErrorStats, keyAttemptStats } = recalculateDerivedStats(userData.history);
        setKeyErrorStats(keyErrorStats);
        setKeyAttemptStats(keyAttemptStats);
      }
      setIsDataLoaded(true);
    } else if (!user) {
      setIsDataLoaded(true);
    }
  }, [userData, user]);



  const [isDataLoaded, setIsDataLoaded] = useState(false);




  useEffect(() => {
    const hideMenu = () => setIsAccessKeyMenuVisible(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        e.preventDefault();
        setIsAccessKeyMenuVisible(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        hideMenu();
      }
    };
    const handleVisibilityChange = () => {
      if (document.hidden) hideMenu();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', hideMenu);
    window.addEventListener('mousedown', hideMenu);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', hideMenu);
      window.removeEventListener('mousedown', hideMenu);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);


  const openSetupModal = () => setIsSetupModalOpen(true);
  const closeSetupModal = () => setIsSetupModalOpen(false);

  const navigateTo = (p: Page) => {
    if (p !== page) {
      previousPageRef.current = page;
    }
    setPage(p);
  };

  const getPreviousPage = () => previousPageRef.current;

  const setRequestFocusOnCodeCallback = useCallback((cb: (() => void) | null) => {
    setFocusRequestCallback(() => cb);
  }, []);

  const requestFocusOnCode = useCallback(() => {
    if (focusRequestCallback) {
      focusRequestCallback();
    }
  }, [focusRequestCallback]);

  const clearPracticeQueue = () => {
    setPracticeQueue([]);
    setCurrentQueueIndex(-1);
  };

  const clearSlowTimer = useCallback(() => {
    if (slowTimerRef.current) {
      clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
  }, []);

  const cancelPrefetch = useCallback(() => {
    if (prefetchTimerRef.current) {
      clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
    if (prefetchAbortRef.current) {
      prefetchAbortRef.current.abort();
      prefetchAbortRef.current = null;
    }
  }, []);

  const schedulePrefetch = useCallback((params: {
    mode: PracticeMode;
    language: Language;
    length: SnippetLength;
    level: SnippetLevel;
    contentTypes: ContentType[];
  }) => {
    // Only prefetch AI-eligible modes (never upload, targeted, error-training, or local JS modes)
    if (params.mode !== 'code' && params.mode !== 'general') return;
    if (params.mode === 'general' && canGenerateLocally(params.contentTypes)) return;

    const targetComboKey = buildComboKey({
      mode: params.mode,
      languageId: params.language.id,
      length: params.length,
      level: params.level,
      contentTypes: params.contentTypes,
    });

    if (prefetchedRef.current?.comboKey === targetComboKey) return;
    // Prefetch circuit breaker: pause 60s after 2 consecutive failures
    if (Date.now() < prefetchCooldownUntilRef.current) return;

    cancelPrefetch();
    prefetchTimerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      prefetchAbortRef.current = controller;
      try {
        const result = params.mode === 'code'
          ? await generateCodeSnippetResult(params.language, params.length, params.level, {
              signal: controller.signal,
              requestKind: 'prefetch',
            })
          : await generateGeneralSnippetResult(params.length, params.level, params.contentTypes, {
              signal: controller.signal,
              requestKind: 'prefetch',
            });

        if (!controller.signal.aborted && result.text) {
          prefetchFailuresRef.current = 0;
          prefetchedRef.current = {
            comboKey: targetComboKey,
            text: result.text,
            snippetId: result.snippetId,
            source: result.source,
          };
        }
      } catch {
        if (!controller.signal.aborted) {
          prefetchFailuresRef.current += 1;
          if (prefetchFailuresRef.current >= 2) {
            prefetchCooldownUntilRef.current = Date.now() + 60_000;
            prefetchFailuresRef.current = 0;
          }
        }
      } finally {
        if (prefetchAbortRef.current === controller) {
          prefetchAbortRef.current = null;
        }
      }
    }, 1500);
  }, [cancelPrefetch]);

  // Discard stale prefetch whenever config changes
  const contentTypesKey = [...new Set(generalContentTypes)].sort().join(',');
  useEffect(() => {
    const activeComboKey = buildComboKey({
      mode: practiceMode,
      languageId: selectedLanguage.id,
      length: snippetLength,
      level: snippetLevel,
      contentTypes: generalContentTypes,
    });
    if (prefetchedRef.current && prefetchedRef.current.comboKey !== activeComboKey) {
      prefetchedRef.current = null;
    }
    cancelPrefetch();
    // Cleanup on unmount
    return () => {
      cancelPrefetch();
    };
  }, [practiceMode, selectedLanguage.id, snippetLength, snippetLevel, contentTypesKey, cancelPrefetch]);

  const applyFallbackSnippet = useCallback((
    target: { mode: PracticeMode; languageId: string; length: SnippetLength; level: SnippetLevel; contentTypes: ContentType[] },
    toastMessage: string
  ) => {
    const fb = target.mode === 'general'
      ? getFallbackGeneralSnippet(target.contentTypes, target.length, target.level)
      : getFallbackCodeSnippet(target.languageId, target.length, target.level);

    setSnippet(convertSpacesToTabs(fb.code));
    setSnippetError(null);
    setSnippetStatus('fallback');
    setSnippetSource('fallback');
    activeSnippetMetaRef.current = null;
    setSessionResetKey(prev => prev + 1);
    showAlert(toastMessage, 'info');
  }, [showAlert]);

  const useFallbackNow = useCallback(() => {
    const target = activeFallbackTargetRef.current;
    if (!target) return;

    clearSlowTimer();
    if (activeRequestAbortRef.current) {
      activeRequestAbortRef.current.abort();
      activeRequestAbortRef.current = null;
    }
    applyFallbackSnippet(target, 'Loaded instant starter snippet.');
    setIsLoadingSnippet(false);
    activeFallbackTargetRef.current = null;
  }, [clearSlowTimer, applyFallbackSnippet]);

  const fetchNewSnippet = useCallback(async (options?: { length?: SnippetLength, level?: SnippetLevel, mode?: PracticeMode, contentTypes?: ContentType[] }) => {
    if (isLoadingSnippet) return false;

    const targetMode = options?.mode || practiceMode;
    const targetLength = options?.length || snippetLength;
    const targetLevel = options?.level || snippetLevel;
    const targetContentTypes = options?.contentTypes || generalContentTypes;
    const targetComboKey = buildComboKey({
      mode: targetMode,
      languageId: selectedLanguage.id,
      length: targetLength,
      level: targetLevel,
      contentTypes: targetContentTypes,
    });

    setSnippetError(null);
    setIsCustomSession(false);

    // Clear targeted keys if switching away from targeted mode
    if (targetMode !== 'targeted') {
      setCurrentTargetedKeys([]);
    }

    // 1. Instant 0ms local JS generation for Numbers / Symbols / Numbers+Symbols
    if (targetMode === 'general' && canGenerateLocally(targetContentTypes)) {
      const localResult = await generateGeneralSnippetResult(targetLength, targetLevel, targetContentTypes);
      setSnippet(convertSpacesToTabs(localResult.text));
      setSnippetStatus('idle');
      setSnippetSource('local');
      activeSnippetMetaRef.current = null;
      setSessionResetKey(prev => prev + 1);
      return true;
    }

    // 2. Instant ~0ms consume from config-matched prefetch slot
    if (
      (targetMode === 'code' || targetMode === 'general') &&
      prefetchedRef.current &&
      prefetchedRef.current.comboKey === targetComboKey
    ) {
      const ready = prefetchedRef.current;
      prefetchedRef.current = null;
      if (ready.snippetId) {
        markSnippetServed(targetComboKey, ready.snippetId);
        activeSnippetMetaRef.current = { snippetId: ready.snippetId, comboKey: targetComboKey, reportedPracticed: false };
      } else {
        activeSnippetMetaRef.current = null;
      }
      setSnippet(convertSpacesToTabs(ready.text));
      setSnippetStatus('idle');
      setSnippetSource(ready.source);
      setSessionResetKey(prev => prev + 1);
      schedulePrefetch({
        mode: targetMode,
        language: selectedLanguage,
        length: targetLength,
        level: targetLevel,
        contentTypes: targetContentTypes,
      });
      return true;
    }

    // 3. Network call (with 8s timeout, 3s slow hint, and automatic fallback for code/general)
    cancelPrefetch();
    const label = targetMode === 'general'
      ? `General · ${targetLength}`
      : `${selectedLanguage.name} · ${targetLength}`;
    setLoadingLabel(label);
    setIsLoadingSnippet(true);
    setSnippet('');
    setSnippetStatus('loading');

    const controller = new AbortController();
    activeRequestAbortRef.current = controller;
    const isFallbackEligible = targetMode === 'code' || targetMode === 'general';
    activeFallbackTargetRef.current = isFallbackEligible
      ? {
          mode: targetMode,
          languageId: selectedLanguage.id,
          length: targetLength,
          level: targetLevel,
          contentTypes: targetContentTypes,
        }
      : null;

    clearSlowTimer();
    slowTimerRef.current = setTimeout(() => {
      setSnippetStatus(prev => (prev === 'loading' ? 'slow' : prev));
    }, 3000);

    try {
      let newSnippet = '';
      let resolvedSource: SnippetSource = 'ai';
      const currentSnippetId = activeSnippetMetaRef.current?.comboKey === targetComboKey
        ? activeSnippetMetaRef.current.snippetId
        : undefined;

      if (targetMode === 'code') {
        const result = await generateCodeSnippetResult(selectedLanguage, targetLength, targetLevel, {
          signal: controller.signal,
          requestKind: 'manual',
          currentSnippetId,
        });
        newSnippet = result.text;
        resolvedSource = result.source;
        if (result.snippetId) {
          markSnippetServed(targetComboKey, result.snippetId);
          activeSnippetMetaRef.current = { snippetId: result.snippetId, comboKey: targetComboKey, reportedPracticed: false };
        } else {
          activeSnippetMetaRef.current = null;
        }
      } else if (targetMode === 'targeted') {
        activeSnippetMetaRef.current = null;
        const keys = currentTargetedKeys;
        if (keys.length > 0) {
          newSnippet = await generateTargetedCodeSnippet(selectedLanguage, keys, targetLength, targetLevel, { signal: controller.signal });
        } else {
          const result = await generateCodeSnippetResult(selectedLanguage, targetLength, targetLevel, { signal: controller.signal });
          newSnippet = result.text;
        }
      } else if (targetMode === 'general') {
        const result = await generateGeneralSnippetResult(targetLength, targetLevel, targetContentTypes, {
          signal: controller.signal,
          requestKind: 'manual',
          currentSnippetId,
        });
        newSnippet = result.text;
        resolvedSource = result.source;
        if (result.snippetId) {
          markSnippetServed(targetComboKey, result.snippetId);
          activeSnippetMetaRef.current = { snippetId: result.snippetId, comboKey: targetComboKey, reportedPracticed: false };
        } else {
          activeSnippetMetaRef.current = null;
        }
      }

      if (controller.signal.aborted) {
        return true; // Already fulfilled by useFallbackNow()
      }

      setSnippet(convertSpacesToTabs(newSnippet));
      setSnippetStatus('idle');
      setSnippetSource(resolvedSource);
      setSessionResetKey(prev => prev + 1);

      if (isFallbackEligible) {
        schedulePrefetch({
          mode: targetMode,
          language: selectedLanguage,
          length: targetLength,
          level: targetLevel,
          contentTypes: targetContentTypes,
        });
      }
      return true;
    } catch (err) {
      if (controller.signal.aborted && activeRequestAbortRef.current !== controller) {
        // Cancelled by user clicking "Use instant snippet"
        return true;
      }

      if (isFallbackEligible) {
        applyFallbackSnippet(
          {
            mode: targetMode,
            languageId: selectedLanguage.id,
            length: targetLength,
            level: targetLevel,
            contentTypes: targetContentTypes,
          },
          'AI took too long — loaded instant starter snippet.'
        );
        return true;
      }

      const errorMessage = err instanceof Error ? err.message : 'Failed to generate snippet. Please try again.';
      setSnippetError(errorMessage);
      setSnippetStatus('idle');
      setSessionResetKey(prev => prev + 1);
      console.error(err);
      return false;
    } finally {
      clearSlowTimer();
      if (activeRequestAbortRef.current === controller) {
        activeRequestAbortRef.current = null;
        activeFallbackTargetRef.current = null;
        setIsLoadingSnippet(false);
      }
    }
  }, [
    selectedLanguage,
    snippetLength,
    snippetLevel,
    isLoadingSnippet,
    practiceMode,
    generalContentTypes,
    currentTargetedKeys,
    cancelPrefetch,
    clearSlowTimer,
    schedulePrefetch,
    applyFallbackSnippet,
  ]);

  const startCustomSession = (code: string, mode?: PracticeMode) => {
    clearPracticeQueue();
    const convertedCode = convertSpacesToTabs(code);
    setSnippet(convertedCode);
    setIsCustomSession(true);
    setCurrentTargetedKeys([]);
    setSessionResetKey(prev => prev + 1);
    if (mode) {
      setPracticeMode(mode);
    }
  };

  const startTargetedSession = useCallback(async (keys: string[], options: { length: SnippetLength, level: SnippetLevel }) => {
    if (isLoadingSnippet) return;

    setPracticeMode('targeted');
    setCurrentTargetedKeys(keys);

    clearPracticeQueue();
    setSnippet('');
    setSnippetError(null);
    setIsCustomSession(false);
    setIsLoadingSnippet(true);

    try {
      const newSnippet = await generateTargetedCodeSnippet(selectedLanguage, keys, options.length, options.level);
      setSnippet(convertSpacesToTabs(newSnippet));
      setSessionResetKey(prev => prev + 1);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch a targeted snippet. Please try again.';
      setSnippetError(errorMessage);
      setSessionResetKey(prev => prev + 1);
      console.error(err);
    } finally {
      setIsLoadingSnippet(false);
    }
  }, [selectedLanguage, isLoadingSnippet]);

  const startErrorPracticeSession = useCallback(async () => {
    if (isLoadingSnippet) return;

    // 1. Gather all error keys
    const allErrorKeys = (Object.entries(keyErrorStats) as [string, number][])
      .filter(([_, count]) => count > 0)
      .sort((a, b) => b[1] - a[1]) // Sort by error count descending
      .map(([key]) => key);

    if (allErrorKeys.length === 0) {
      showAlert("No error history found! Practice more to generate error data.", 'info');
      return;
    }

    setPracticeMode('error-training');
    setCurrentTargetedKeys(allErrorKeys); // Set for highlighting

    clearPracticeQueue();
    setSnippet('');
    setSnippetError(null);
    setIsCustomSession(false);
    setIsLoadingSnippet(true);

    try {
      // Prepare the stats object for the generator
      const statsForGenerator: Record<string, { errors: number; attempts: number }> = {};

      // We need to combine error stats with attempt stats
      allErrorKeys.forEach(key => {
        const errors = keyErrorStats[key] || 0;
        const attempts = keyAttemptStats[key] || errors; // Fallback to errors if attempts missing
        statsForGenerator[key] = { errors, attempts };
      });

      const newSnippet = await generateErrorPracticeSnippet(statsForGenerator, snippetLength);
      setSnippet(convertSpacesToTabs(newSnippet));
      setSessionResetKey(prev => prev + 1);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to generate error practice snippet.';
      setSnippetError(errorMessage);
      setSessionResetKey(prev => prev + 1);
      console.error(err);
    } finally {
      setIsLoadingSnippet(false);
    }
  }, [keyErrorStats, keyAttemptStats, isLoadingSnippet, showAlert, snippetLength]);

  const loadSnippetFromQueue = useCallback((index: number) => {
    if (practiceQueue[index]) {
      const item = practiceQueue[index];
      setSnippet(item.code);
      setSelectedLanguage(item.language);
      setCurrentQueueIndex(index);
      setIsCustomSession(true);
      setCurrentTargetedKeys([]);
      setSnippetError(null);
      setIsLoadingSnippet(false);
      setSessionResetKey(prev => prev + 1);
    }
  }, [practiceQueue]);

  const startMultiFileSession = async (files: File[]) => {
    setIsLoadingSnippet(true);
    setSnippet('');
    clearPracticeQueue();

    const readFile = (file: File): Promise<PracticeQueueItem & { isValid: boolean }> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const rawCode = e.target?.result as string;
          const trimmedCode = rawCode.trim();

          const normalizedCode = rawCode.replace(/\r\n?/g, '\n');
          const convertedCode = convertSpacesToTabs(normalizedCode);
          resolve({
            code: convertedCode,
            name: file.name,
            language: getLanguageFromExtension(file.name),
            isValid: trimmedCode.length >= 2,
          });
        };
        reader.onerror = (e) => reject(e);
        reader.readAsText(file);
      });

    try {
      const allItems = await Promise.all(files.map(readFile));

      const validQueue = allItems.filter(item => item.isValid);
      const invalidQueue = allItems.filter(item => !item.isValid);

      if (invalidQueue.length > 0) {
        const invalidNames = invalidQueue.map(f => f.name).join(', ');
        showAlert(`Ignored files with less than 2 characters: ${invalidNames}`, 'warning', 6000);
      }

      if (validQueue.length === 0) {
        showAlert("All selected files are invalid. Code must be at least 2 characters long.", 'error');
        throw new Error("All selected files are invalid.");
      }

      setPracticeQueue(validQueue);
      const item = validQueue[0];
      setSnippet(item.code);
      setSelectedLanguage(item.language);
      setCurrentQueueIndex(0);
      setIsCustomSession(true);
      setSnippetError(null);
      setSessionResetKey(prev => prev + 1);

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to process files.';
      setSnippetError(errorMessage);
      setSessionResetKey(prev => prev + 1);
      console.error(err);
      throw err;
    } finally {
      setIsLoadingSnippet(false);
    }
  };

  const loadNextSnippetInQueue = useCallback(() => {
    const nextIndex = currentQueueIndex + 1;
    if (nextIndex < practiceQueue.length) {
      loadSnippetFromQueue(nextIndex);
    }
  }, [currentQueueIndex, practiceQueue, loadSnippetFromQueue]);





  const saveHistoryToCloud = async (newHistory: PracticeStats[]) => {
    if (user) {
      try {
        console.log("Saving history to cloud...", newHistory.length);
        await setDoc(doc(db, 'users', user.uid), { history: newHistory }, { merge: true });
        console.log("Cloud save successful.");
      } catch (error) {
        console.error("Failed to save history:", error);
        showAlert("Failed to sync with cloud. Please check your connection.", 'error');
      }
    }
  };


  const addPracticeResult = (stats: PracticeStats) => {
    const finalStats = { ...stats };
    if (practiceMode === 'general') {
      finalStats.language = 'General';
    }

    // Compute synchronously from current history so localStorage & Cloud never receive an empty [] snapshot
    const existingIndex = practiceHistory.findIndex(s => s.id === finalStats.id);
    const newHistory =
      existingIndex >= 0
        ? practiceHistory.map((item, idx) => (idx === existingIndex ? finalStats : item))
        : [...practiceHistory, finalStats].slice(-100);

    setPracticeHistory(newHistory);

    // Save to localStorage immediately (quota-safe)
    safeSetStorageItem('practiceHistory', JSON.stringify(newHistory));

    // Explicitly Save to Cloud
    saveHistoryToCloud(newHistory);

    const newDailyTime = updateDailyPracticeTime(finalStats.duration);
    setDailyPracticeTime(newDailyTime);

    // Recalculate & persist derived key stats consistently
    const { keyErrorStats: nextErrors, keyAttemptStats: nextAttempts } = recalculateDerivedStats(newHistory);
    setKeyErrorStats(nextErrors);
    setKeyAttemptStats(nextAttempts);
    safeSetStorageItem('keyErrorStats', JSON.stringify(nextErrors));
    safeSetStorageItem('keyAttemptStats', JSON.stringify(nextAttempts));
  };


  const showAccessKeyMenu = () => setIsAccessKeyMenuVisible(true);
  const hideAccessKeyMenu = () => setIsAccessKeyMenuVisible(false);

  const reloadDataFromStorage = useCallback(() => {
    const savedTheme = localStorage.getItem('theme');
    setTheme(savedTheme ? (savedTheme as 'light' | 'dark') : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

    const savedLangId = localStorage.getItem('selectedLanguage');
    setSelectedLanguage(SUPPORTED_LANGUAGES.find(l => l.id === savedLangId) || SUPPORTED_LANGUAGES[0]);

    setPracticeHistory(safeParseJSON('practiceHistory', []));
    setKeyErrorStats(safeParseJSON('keyErrorStats', {}));
    setKeyAttemptStats(safeParseJSON('keyAttemptStats', {}));

    setWpmGoal(parseInt(localStorage.getItem('wpmGoal') || '20', 10));
    setAccuracyGoal(parseInt(localStorage.getItem('accuracyGoal') || '95', 10));
    setTimeGoal(parseInt(localStorage.getItem('timeGoal') || '15', 10));
    const today = getLocalDateKey();
    const storedDate = localStorage.getItem('dailyPracticeDate');
    if (storedDate === today) {
      setDailyPracticeTime(Number(localStorage.getItem('dailyPracticeTime') || '0'));
    } else {
      setDailyPracticeTime(0);
    }

    const savedMode = localStorage.getItem('practiceMode') as PracticeMode | null;
    if (savedMode) setPracticeMode(savedMode);

    const savedLength = localStorage.getItem('snippetLength') as SnippetLength | null;
    if (savedLength) setSnippetLength(savedLength);

    const savedLevel = localStorage.getItem('snippetLevel') as SnippetLevel | null;
    if (savedLevel) setSnippetLevel(savedLevel);

    const savedThreshold = localStorage.getItem('blockOnErrorThreshold');
    if (savedThreshold !== null && !Number.isNaN(Number(savedThreshold))) {
      setBlockOnErrorThreshold(Number(savedThreshold));
    }

    const savedFontSize = localStorage.getItem('fontSize') as FontSize | null;
    if (savedFontSize && FONT_SIZES.includes(savedFontSize)) {
      setFontSize(savedFontSize);
    }

    const savedShowKeyboard = localStorage.getItem('showKeyboard');
    if (savedShowKeyboard !== null) setShowKeyboard(savedShowKeyboard === 'true');

    const savedShowHandGuide = localStorage.getItem('showHandGuide');
    if (savedShowHandGuide !== null) setShowHandGuide(savedShowHandGuide === 'true');

    setSetupTab((localStorage.getItem('setupTab') as 'generate' | 'upload') || 'generate');

    // Reload General Content Types
    setGeneralContentTypes(safeParseJSON('generalContentTypes', ['characters']));
  }, []);

  const handleStartFromSetup = useCallback(async (length: SnippetLength | null, level: SnippetLevel | null, customCode?: string | null, mode?: PracticeMode, newContentTypes?: ContentType[]) => {
    if (customCode) {
      startCustomSession(customCode, mode);
      closeSetupModal();
      navigateTo('practice');
    } else {
      // Update state if provided
      if (length) setSnippetLength(length);
      if (level) setSnippetLevel(level);
      if (mode) setPracticeMode(mode);
      // Ensure we update the state with the latest selection for persistence
      if (newContentTypes) setGeneralContentTypes(newContentTypes);

      closeSetupModal();
      navigateTo('practice');

      await fetchNewSnippet({
        length: length || snippetLength,
        level: level || snippetLevel,
        mode: mode || practiceMode,
        // Pass explicitly, falling back to state
        contentTypes: newContentTypes || generalContentTypes
      });
    }
  }, [closeSetupModal, startCustomSession, fetchNewSnippet, snippetLength, snippetLevel, practiceMode, generalContentTypes, navigateTo]);

  const handleNextSnippet = useCallback(() => {
    if (practiceQueue.length > 0 && currentQueueIndex < practiceQueue.length - 1) {
      loadNextSnippetInQueue();
    } else {
      fetchNewSnippet();
    }
  }, [practiceQueue, currentQueueIndex, loadNextSnippetInQueue, fetchNewSnippet]);

  const handlePracticeSame = useCallback(() => {
    setSessionResetKey(prev => prev + 1);
  }, []);

  const handleSetupNew = useCallback(() => {
    openSetupModal();
    setSessionResetKey(prev => prev + 1);
  }, [openSetupModal]);

  const deletePracticeSession = useCallback((timestamp: number) => {
    // 1. Calculate new history synchronously based on current state
    const sessionToDelete = practiceHistory.find(s => s.timestamp === timestamp);
    if (!sessionToDelete) return;

    const newHistory = practiceHistory.filter(s => s.timestamp !== timestamp);

    // 2. Recalculate derived key stats so deleted session errors don't stay stale
    const { keyErrorStats: nextErrors, keyAttemptStats: nextAttempts } = recalculateDerivedStats(newHistory);

    // 3. Update Local State
    setPracticeHistory(newHistory);
    setKeyErrorStats(nextErrors);
    setKeyAttemptStats(nextAttempts);

    // 4. Save to localStorage immediately (quota-safe)
    safeSetStorageItem('practiceHistory', JSON.stringify(newHistory));
    safeSetStorageItem('keyErrorStats', JSON.stringify(nextErrors));
    safeSetStorageItem('keyAttemptStats', JSON.stringify(nextAttempts));

    // 5. Update Daily Stats using consistent local date key
    const sessionDateKey = getLocalDateKey(new Date(sessionToDelete.timestamp));
    const todayDateKey = getLocalDateKey();
    if (sessionDateKey === todayDateKey) {
      setDailyPracticeTime(prevTime => Math.max(0, prevTime - sessionToDelete.duration));
      const currentDailyTime = Number(localStorage.getItem('dailyPracticeTime') || '0');
      safeSetStorageItem('dailyPracticeTime', String(Math.max(0, currentDailyTime - sessionToDelete.duration)));
    }

    // 6. Update Cloud
    saveHistoryToCloud(newHistory);

  }, [practiceHistory, user]);

  const clearPracticeHistory = useCallback(async () => {
    // 1. Reset State to Defaults
    setPracticeHistory([]);
    setDailyPracticeTime(0);
    setKeyErrorStats({});
    setKeyAttemptStats({});

    // Preferences Reset
    setTheme('light'); // User Request: Default to Light
    setSelectedLanguage(SUPPORTED_LANGUAGES.find(l => l.id === 'python') || SUPPORTED_LANGUAGES[0]);
    setPracticeMode('code');
    setGeneralContentTypes(['characters']);
    setSnippetLength('medium');
    setSnippetLevel('medium');
    setBlockOnErrorThreshold(2);
    setFontSize('md');
    setWpmGoal(20);
    setAccuracyGoal(95);
    setTimeGoal(15);
    setShowKeyboard(window.innerWidth >= 768);
    setShowHandGuide(true);

    // 2. Clear Local Storage "Cache" (Comprehensive)
    const keysToRemove = [
      'practiceHistory', 'keyErrorStats', 'keyAttemptStats', 'dailyPracticeTime', 'dailyPracticeDate',
      'theme', 'selectedLanguage', 'practiceMode', 'generalContentTypes', 'snippetLength', 'snippetLevel',
      'blockOnErrorThreshold', 'fontSize', 'wpmGoal', 'accuracyGoal', 'timeGoal',
      'setupTab', 'sessionResultToShow', 'continuedSession', 'showKeyboard', 'showHandGuide',
      'showVirtualHands', 'handAnimationEnabled', 'appSettings'
    ];
    keysToRemove.forEach(k => localStorage.removeItem(k));

    // 3. Clear Cloud Data (Hard Wipe)
    if (user) {
      try {
        console.log("Wiping cloud data...");
        // Overwrite document with empty history (keep defaults consistent with Light mode)
        await setDoc(doc(db, 'users', user.uid), {
          history: [],
        });
        console.log("Cloud wipe successful.");
        showAlert("All history and preferences cleared from device and cloud.", 'info');
      } catch (error) {
        console.error("Failed to wipe cloud data:", error);
        showAlert("Failed to clear cloud data. Please check connection.", 'error');
      }
    } else {
      showAlert("All local history and preferences cleared.", 'info');
    }
  }, [user, showAlert]);



  const value: AppContextType = {
    theme, toggleTheme,
    selectedLanguage, setSelectedLanguage: updateSelectedLanguage,
    snippet, isLoadingSnippet, snippetError, snippetStatus, snippetSource, loadingLabel, useFallbackNow, markActiveSnippetPracticed, fetchNewSnippet, startCustomSession, startTargetedSession, startErrorPracticeSession,
    isCustomSession, isMultiFileSession: practiceQueue.length > 0,
    snippetLength, setSnippetLength: updateSnippetLength,
    snippetLevel, setSnippetLevel: updateSnippetLevel,
    blockOnErrorThreshold, setBlockOnErrorThreshold: updateBlockOnErrorThreshold,
    fontSize, increaseFontSize, decreaseFontSize,
    showKeyboard, toggleKeyboard,
    showHandGuide, toggleHandGuide,
    showVirtualHands, toggleVirtualHands,
    handAnimationEnabled, toggleHandAnimation,
    page, navigateTo, getPreviousPage,
    isSetupModalOpen, openSetupModal, closeSetupModal,
    isInitialSetupComplete,
    setupTab, setSetupTab: updateSetupTab,
    practiceHistory, addPracticeResult,
    keyErrorStats, keyAttemptStats,
    wpmGoal, accuracyGoal, timeGoal, dailyPracticeTime, setGoals,
    isAccessKeyMenuVisible, showAccessKeyMenu, hideAccessKeyMenu,
    currentTargetedKeys, setCurrentTargetedKeys,
    lastPracticeAction, setLastPracticeAction,
    setRequestFocusOnCodeCallback, requestFocusOnCode,
    practiceQueue, currentQueueIndex, startMultiFileSession, loadNextSnippetInQueue,
    alertMessage, showAlert,
    reloadDataFromStorage,

    practiceMode, setPracticeMode: updatePracticeMode,
    generalContentTypes, setGeneralContentTypes: updateGeneralContentTypes,
    sessionResetKey,
    handleStartFromSetup, handleNextSnippet, handlePracticeSame, handleSetupNew,
    deletePracticeSession, clearPracticeHistory,
    isAnyModalOpen, registerModalOpen, registerModalClose,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};