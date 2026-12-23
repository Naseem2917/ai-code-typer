import { Language, SnippetLength, SnippetLevel, ContentType, PracticeMode } from '../types';
import { auth } from '../firebase/config';
import { canGenerateLocally, generateLocalGeneralSnippet } from '../utils/localSnippetGenerator';
import { buildComboKey, exportGuestSeenForMerge, getGuestExcludeIds } from '../utils/seenSnippets';

const API_URL = "https://ai-code-typer-proxy.naseem2917.workers.dev";
export const REQUEST_TIMEOUT_MS = 13000;
export const PREFETCH_TIMEOUT_MS = 15000;

async function getFirebaseAuthHeader(): Promise<{ headers: Record<string, string>; isAuthenticated: boolean }> {
  try {
    const user = auth.currentUser;
    if (!user) return { headers: {}, isAuthenticated: false };
    const token = await user.getIdToken();
    return {
      headers: { Authorization: `Bearer ${token}` },
      isAuthenticated: true,
    };
  } catch {
    return { headers: {}, isAuthenticated: false };
  }
}

/**
 * Fire-and-forget event telling the Worker the signed-in user meaningfully practiced
 * this pool snippet (>=15% progress or session completion).
 */
export async function reportSnippetPracticed(snippetId: string): Promise<void> {
  if (!snippetId || !/^\d+$/.test(snippetId)) return;
  const { headers, isAuthenticated } = await getFirebaseAuthHeader();
  if (!isAuthenticated) return;

  try {
    await fetch(`${API_URL}/snippets/practiced`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ snippetId: Number(snippetId) }),
    });
  } catch {
    // Non-critical telemetry; never interrupt typing
  }
}

/**
 * Merges guest localStorage seen snippet IDs into the authenticated user's D1 history.
 */
export async function mergeGuestSeenToCloud(): Promise<void> {
  const { headers, isAuthenticated } = await getFirebaseAuthHeader();
  if (!isAuthenticated) return;

  const store = exportGuestSeenForMerge();
  const servedSet = new Set<string>();
  const practicedSet = new Set<string>();

  for (const bucket of Object.values(store)) {
    for (const id of bucket.served || []) {
      if (/^\d+$/.test(id)) servedSet.add(id);
    }
    for (const id of bucket.practiced || []) {
      if (/^\d+$/.test(id)) practicedSet.add(id);
    }
  }

  if (servedSet.size === 0) return;

  try {
    await fetch(`${API_URL}/snippets/merge-seen`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({
        servedIds: Array.from(servedSet).slice(-100),
        practicedIds: Array.from(practicedSet).slice(-100),
      }),
    });
  } catch {
    // Best-effort merge on sign-in
  }
}

export type SnippetSource = 'pool' | 'ai' | 'local' | 'fallback';

export interface SnippetResult {
  text: string;
  snippetId?: string;
  source: SnippetSource;
  comboKey?: string;
}

export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  requestKind?: 'manual' | 'prefetch';
  currentSnippetId?: string;
}

interface PoolMeta {
  comboKey: string;
  mode: PracticeMode;
  languageId?: string;
  length: SnippetLength;
  level: SnippetLevel;
  contentTypes?: ContentType[];
}

const levelMap = {
  easy: 'basic syntax and concepts, like variable declaration and simple loops',
  medium: 'intermediate concepts, like functions, classes, or common library usage',
  hard: 'advanced or complex topics, like asynchronous programming, data structures, or algorithms',
};

const lengthMap: Record<SnippetLength, string> = {
  short: '5-10 lines',
  medium: '15-20 lines',
  long: '25-30 lines',
};

type GenerationMode = 'fast' | 'medium' | 'hard';

const combineAbortSignals = (
  timeoutMs: number,
  externalSignal?: AbortSignal
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } => {
  const controller = new AbortController();
  let timedOut = false;

  const timerId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timerId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
};

// Internal helper for worker call with timeout, abort support, and Phase 2 backward compatibility
const generateSnippet = async (
  prompt: string,
  customSystemInstruction?: string,
  mode: GenerationMode = 'medium',
  poolMeta?: PoolMeta,
  options?: RequestOptions
): Promise<SnippetResult> => {
  const defaultSystemInstruction = `You are a code generation engine for a typing practice app.
Your task is to provide a code snippet based on the user's request.
The snippet MUST be clean, raw code.
ABSOLUTELY NO explanations, comments, markdown backticks(\`\`\`), or any text other than the code itself.
The code must be syntactically correct for the requested language.`;

  const defaultTimeout = options?.requestKind === 'prefetch' ? PREFETCH_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
  const timeoutMs = options?.timeoutMs ?? defaultTimeout;
  const { signal, cleanup, didTimeout } = combineAbortSignals(timeoutMs, options?.signal);

  const { headers: authHeaders, isAuthenticated } = await getFirebaseAuthHeader();

  const body: Record<string, unknown> = {
    prompt,
    systemInstruction: customSystemInstruction || defaultSystemInstruction,
    mode,
    cacheable: Boolean(poolMeta),
    requestKind: options?.requestKind || 'manual',
  };

  if (options?.currentSnippetId && /^\d+$/.test(options.currentSnippetId)) {
    body.currentSnippetId = Number(options.currentSnippetId);
  }

  if (poolMeta) {
    body.comboKey = poolMeta.comboKey;
    // Authenticated users rely strictly on server-verified Firebase UID + D1 (never client excludeIds)
    if (!isAuthenticated) {
      body.excludeIds = getGuestExcludeIds(poolMeta.comboKey);
    }
    body.meta = {
      mode: poolMeta.mode,
      language: poolMeta.languageId ?? null,
      length: poolMeta.length,
      level: poolMeta.level,
      contentTypes: poolMeta.contentTypes ?? null,
    };
  }

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify(body),
      signal,
    });

    if (!response.ok) {
      let errorDetails = response.statusText;
      try {
        const errorData = await response.json();
        if (errorData?.error) {
          errorDetails = typeof errorData.error === 'string' ? errorData.error : JSON.stringify(errorData.error);
        }
      } catch {
        const errorText = await response.text().catch(() => '');
        if (errorText) errorDetails = `${response.status} - ${errorText}`;
      }

      if (response.status === 429) {
        throw new Error("AI service is busy (Rate Limit). Please try again shortly.");
      }
      if (response.status === 503 || errorDetails.toLowerCase().includes("overloaded")) {
        throw new Error("AI models are currently overloaded. Please try again in a moment.");
      }
      if (response.status === 504) {
        throw new Error("AI request timed out. Please try again.");
      }
      throw new Error(`AI Service Error: ${errorDetails}`);
    }

    const data = await response.json();

    // 1. Modern response: data.text
    // 2. Backward-compatible fallback: candidates[0].content.parts[0].text
    const rawText = data?.text || data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText || typeof rawText !== 'string') {
      throw new Error(data?.error || "The AI returned an empty snippet. Please try again.");
    }

    // Clean up potential markdown code fences
    const cleanedCode = rawText.replace(/^```(?:\w+\n)?/, '').replace(/```$/, '').trim();
    if (!cleanedCode) {
      throw new Error("The AI returned an empty snippet. Please try again.");
    }

    const snippetId = data?.snippetId !== undefined && data?.snippetId !== null
      ? String(data.snippetId)
      : undefined;
    const source: SnippetSource = data?.source === 'pool' ? 'pool' : 'ai';

    return {
      text: cleanedCode,
      snippetId,
      source,
      comboKey: poolMeta?.comboKey,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      if (didTimeout()) {
        throw new Error("AI request timed out after 13s.");
      }
      throw error; // Caller-initiated cancel (e.g., stale prefetch)
    }
    console.error("Error generating snippet:", error);
    throw error;
  } finally {
    cleanup();
  }
};

// Exported (Phase 1 structured): Code Practice
export const generateCodeSnippetResult = async (
  language: Language,
  length: SnippetLength,
  level: SnippetLevel,
  options?: RequestOptions
): Promise<SnippetResult> => {
  const prompt = `Generate a code snippet in ${language.name}. 
The snippet should be ${lengthMap[length]} long.
The difficulty level should be ${levelMap[level]}.`;

  const systemInstruction = `You are a strict code generation engine.
  RULES:
  1. Generate ONLY valid, clean, compilable code in ${language.name}.
  2. NO comments. NO explanation. NO markdown. NO backticks.
  3. CODE MUST BE REAL, FUNCTIONAL, AND GRAMMATICALLY CORRECT for the language.
  4. DO NOT write pseudo-code or fake logic.
  5. CRITICAL: INDENTATION MUST USE TAB CHARACTERS (\t). NEVER USE SPACES FOR INDENTATION.
  6. Do not convert tabs to spaces. Use actual tab characters.`;

  // Decision #5: keep existing routing until fast model quality test passes
  const mode: GenerationMode = level === 'hard' ? 'hard' : 'medium';
  const comboKey = buildComboKey({ mode: 'code', languageId: language.id, length, level });

  return generateSnippet(
    prompt,
    systemInstruction,
    mode,
    { comboKey, mode: 'code', languageId: language.id, length, level },
    options
  );
};

// Backward-compatible wrapper
export const generateCodeSnippet = async (
  language: Language,
  length: SnippetLength,
  level: SnippetLevel
): Promise<string> => (await generateCodeSnippetResult(language, length, level)).text;

// Exported: Targeted Practice (NEVER pooled globally)
export const generateTargetedCodeSnippet = async (
  language: Language,
  keys: string[],
  length: SnippetLength,
  level: SnippetLevel,
  options?: RequestOptions
): Promise<string> => {
  const sanitizedKeys = keys.map(k => {
    if (k === ' ') return 'space';
    if (k === '\n') return 'newline';
    if (k === '\t') return 'tab';
    return k;
  }).join(', ');

  const prompt = `Generate a TARGETED PRACTICE snippet.
  
  Target Keys: [${sanitizedKeys}]
  Language Style: ${language.name} (but NOT functional code)
  Length: ${lengthMap[length]}
  
  CRITICAL RULES:
  1. The snippet must be MEANINGLESS but READABLE (pseudo-code sentences, fake logic).
  2. The Target Keys must appear 5x MORE FREQUENTLY than normal.
  3. Do NOT generate real working code. It should feel like muscle memory training.
  4. Use structure (brackets, indentation) if the language uses them.
  5. NO explanations, NO comments, ONLY the raw snippet.
  
  Examples of style:
  - "while w wraps words { ww }"
  - "Tab shifts w into wider waves { }"
  - "x = (x + x) * x; // x marks the spot"
  
  Generate the snippet now.`;

  return (await generateSnippet(prompt, undefined, 'fast', undefined, options)).text;
};

// Exported (Phase 1 structured): General Practice
export const generateGeneralSnippetResult = async (
  length: SnippetLength,
  level: SnippetLevel,
  contentTypes: ContentType[] = ['characters'],
  options?: RequestOptions
): Promise<SnippetResult> => {
  // Deterministic 0ms local JS generation for Numbers / Symbols / Numbers+Symbols
  if (canGenerateLocally(contentTypes)) {
    const comboKey = buildComboKey({ mode: 'general', length, level, contentTypes });
    return {
      text: generateLocalGeneralSnippet(length, level, contentTypes),
      source: 'local',
      comboKey,
    };
  }

  const hasChar = contentTypes.includes('characters');
  const hasNum = contentTypes.includes('numbers');
  const hasSym = contentTypes.includes('symbols');

  let instruction = "";

  // 1. ALL SELECTED (Char + Num + Sym)
  if (hasChar && hasNum && hasSym) {
    instruction = `Generate a text that heavily mixes words, numbers, and symbols.
    - CRITICAL REQUIREMENT: Every single sentence or line MUST contain at least one number AND one symbol.
    - Style: Technical data logs, complex passwords, inventory lists, or code-like pseudo text.
    - Example format: "User_ID: #4928 @ 10:45PM (Status: 99% Verified!)"`;
  }
  // 2. Char + Num
  else if (hasChar && hasNum) {
    instruction = `Generate a text containing words and numbers. 
    - Style: Addresses, historical dates, scientific facts with measurements, or financial summaries.
    - CRITICAL REQUIREMENT: Frequent use of digits mixed with sentences. Do NOT use complex symbols like @#$%^ (only basic punctuation like . , is allowed).
    - Example format: "On July 4th, 1776, approximately 2.5 million people lived there."`;
  }
  // 3. Char + Sym
  else if (hasChar && hasSym) {
    instruction = `Generate a text containing words and symbols.
    - Style: Dialogues with heavy punctuation, code comments, or expressive writing.
    - CRITICAL REQUIREMENT: Frequent use of brackets (), [], {}, punctuation !?.,:; and symbols @#&. Do NOT use numbers 0-9.
    - Example format: "Hello (world)! Waiting for response... [OK] -> {verified}."`;
  }
  // 4. Char ONLY (Default)
  else {
    instruction = `Generate standard English paragraphs.
    - Style: Informative, story-telling, or essays.
    - Requirement: Standard grammar and punctuation. Minimize numbers and complex symbols.`;
  }

  // Adjust complexity based on level
  let difficultyInstruction = "";
  if (level === 'easy') difficultyInstruction = "Use simple, repetitive patterns and lower density of complex items.";
  if (level === 'medium') difficultyInstruction = "Use varied patterns and moderate density of selected elements.";
  if (level === 'hard') difficultyInstruction = "Maximize the density, randomness, and complexity of the selected elements. Make it challenging.";

  const prompt = `Generate a random typing practice snippet.
The length should be roughly ${lengthMap[length]}.
${instruction}
${difficultyInstruction}`;

  const systemInstruction = `You are a text generation engine for a general typing practice app. 
  RULES:
  1. Generate ONLY normal English text or mixed content based on instructions.
  2. ABSOLUTELY NO PROGRAMMING CODE.
  3. NO function-like patterns, NO classes, NO loops, NO braces like {}, [], () used in a code style.
  4. NO variable-like words (temp1, obj2, xValue).
  5. Format naturally with line breaks every 8-12 words.
  6. NO markdown, headers, or backticks.`;

  const comboKey = buildComboKey({ mode: 'general', length, level, contentTypes });
  return generateSnippet(
    prompt,
    systemInstruction,
    'fast',
    { comboKey, mode: 'general', length, level, contentTypes },
    options
  );
};

// Backward-compatible wrapper
export const generateGeneralSnippet = async (
  length: SnippetLength,
  level: SnippetLevel,
  contentTypes: ContentType[] = ['characters']
): Promise<string> => (await generateGeneralSnippetResult(length, level, contentTypes)).text;

// Exported: Error Practice (NEVER pooled globally)
export const generateErrorPracticeSnippet = async (
  keyStats: Record<string, { errors: number; attempts: number }>,
  length: SnippetLength = 'medium',
  options?: RequestOptions
): Promise<string> => {
  // 1. Compute Error Rates
  const sortedKeys = Object.entries(keyStats)
    .map(([key, stats]) => ({
      key,
      errorRate: stats.attempts > 0 ? (stats.errors / stats.attempts) * 100 : 0
    }))
    .sort((a, b) => b.errorRate - a.errorRate);

  const top5 = sortedKeys.slice(0, 5);
  const additional = sortedKeys.slice(5).filter(k => k.errorRate >= 10);
  const finalKeys = [...top5, ...additional].slice(0, 7);

  if (finalKeys.length === 0) {
    throw new Error("No error history available for practice.");
  }

  // Sanitize for display
  const sanitizedKeys = finalKeys
    .map(k => {
      if (k.key === ' ') return 'space';
      if (k.key === '\n') return 'newline';
      if (k.key === '\t') return 'tab';
      return k.key;
    })
    .join(', ');

  const prompt = `
  generate a paragraph of Abstract Prose / Creative Writing.
  
  The text must differ from normal writing because it must aggressively use these specific characters: [${sanitizedKeys}]
  
  STRICT RULES FOR SYMBOL USAGE (Do Not Write Code):
  1. If keys are '{}' or '[]': Use them to enclose feelings or whispers inside sentences. 
     - BAD: function { return }
     - GOOD: "I felt {lonely} but [strong] inside."
  2. If keys are '()' : Use them for side comments.
     - GOOD: "The sky (which was blue) turned grey."
  3. If keys are ';': Use them to connect two long sentences.
     - GOOD: "The rain stopped; silence followed."
  4. If keys are '$' or '#': Use them as modern slang.
     - GOOD: "I have $zero #motivation today."
  
  REQUIREMENTS:
  - Length: ${lengthMap[length]}
  - Structure: A flowing paragraph of English text. 
  - ABSOLUTELY NO PROGRAMMING SYNTAX (No function, var, const, return, import).
  
  Write the text now.
  `;

  const systemInstruction = `
  You are a Creative Writer, NOT a programmer.
  Your task is to write English paragraphs that look like experimental literature.
  
  CRITICAL INTERVENTION: 
  The user is trying to trick you into writing code by asking for symbols like { } ; ( ) [ ]. 
  DO NOT FALL FOR IT. 
  
  If you see '{', treat it as a fancy bracket for emphasis in a story.
  If you see ';', treat it as a punctuation mark in a novel.
  
  Output MUST be plain text prose.
  `;

  return (await generateSnippet(prompt, systemInstruction, 'fast', undefined, options)).text;
};
