import React, { useContext, useEffect, useRef, useCallback, useState, useLayoutEffect } from 'react';
import {
  FileCode2,
  X,
  RotateCcw,
  Play,
  Pause,
  Copy,
  Check,
  ShieldAlert,
  Hand,
  MoreHorizontal,
  AlertTriangle,
  Keyboard as KeyboardIcon,
  Minus,
  Plus,
} from 'lucide-react';
import { AppContext } from '../context/AppContext';
import useTypingGame from '../hooks/useTypingGame';
import { CodeEditor, CodeEditorHandle } from './CodeEditor';
import StatsDisplay from './StatsDisplay';
import Keyboard from './Keyboard';
import { Button } from './ui/Button';
import { Keycap } from './ui/Keycap';
import { ResultsModal } from './ResultsModal';
import { TargetedResultsModal } from './TargetedResultsModal';
import { FrustrationModal } from './FrustrationModal';
import { MobileActionMenu } from './ui/MobileActionMenu';
import { Dropdown, DropdownItem, DropdownRef } from './ui/Dropdown';
import { FingerHintPill } from './FingerHintPill';
import { resolveKeyTarget } from '../utils/fingerMapping';
import { soundManager } from '../utils/soundManager';
import { PausedSessionData, FinishedSessionData, FontSize } from '../types';

const FONT_SIZES: FontSize[] = ['sm', 'md', 'lg', 'xl'];

const blockOnErrorOptions = [
  { label: 'Off', value: 0 },
  { label: 'After 1 error', value: 1 },
  { label: 'After 2 errors', value: 2 },
  { label: 'After 3 errors', value: 3 },
];

const MODE_LABELS: Record<string, string> = {
  code: 'Code',
  general: 'General',
  targeted: 'Targeted',
  'error-training': 'Error drill',
};

const PracticeQueueSidebar: React.FC = () => {
  const context = useContext(AppContext);
  if (!context) return null;
  const { practiceQueue, currentQueueIndex } = context;

  return (
    <div className="surface-card rounded-panel flex flex-col h-full overflow-hidden">
      <div className="px-3.5 py-2.5 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] flex items-center justify-between">
        <span className="text-[12px] font-semibold text-[var(--text-primary)]">Queue</span>
        <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
          {currentQueueIndex + 1} / {practiceQueue.length}
        </span>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {practiceQueue.map((item, index) => {
          const isActive = index === currentQueueIndex;
          const previewText =
            typeof item?.code === 'string'
              ? item.code.slice(0, 48).replace(/\s+/g, ' ').trim()
              : '';
          return (
            <div
              key={`${item.name}-${index}`}
              className={`p-2.5 rounded-control border text-left ${
                isActive
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                  : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span
                  className={`text-[12px] font-medium truncate ${
                    isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {item.name || `Snippet ${index + 1}`}
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                  {item.language?.name}
                </span>
              </div>
              {previewText && (
                <div className="font-mono text-[11px] text-[var(--text-muted)] truncate">
                  {previewText}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const PracticePage: React.FC = () => {
  const context = useContext(AppContext);
  if (!context) return null;

  const {
    snippet,
    isLoadingSnippet,
    snippetError,
    snippetStatus,
    snippetSource,
    loadingLabel,
    useFallbackNow,
    markActiveSnippetPracticed,
    selectedLanguage,
    fetchNewSnippet,
    showKeyboard,
    toggleKeyboard,
    showHandGuide,
    toggleHandGuide,
    showVirtualHands,
    toggleVirtualHands,
    handAnimationEnabled,
    fontSize,
    increaseFontSize,
    decreaseFontSize,
    addPracticeResult,
    navigateTo,
    isCustomSession,
    currentTargetedKeys,
    setCurrentTargetedKeys,
    setLastPracticeAction,
    lastPracticeAction,
    blockOnErrorThreshold,
    setBlockOnErrorThreshold,
    requestFocusOnCode,
    practiceQueue,
    currentQueueIndex,
    loadNextSnippetInQueue,
    isSetupModalOpen,
    openSetupModal,
    restorePracticeSession,
    sessionResetKey,
    practiceMode,
  } = context as any;

  const currentSessionId = useRef<string>(Date.now().toString());
  const [isResultsModalOpen, setIsResultsModalOpen] = useState(false);
  const [isTargetedResultsModalOpen, setIsTargetedResultsModalOpen] = useState(false);
  const [lastStats, setLastStats] = useState({
    wpm: 0,
    accuracy: 0,
    errors: 0,
    duration: 0,
    errorMap: {},
    attemptMap: {},
  });
  const [isCapsLockOn, setIsCapsLockOn] = useState(false);
  const [isShiftPressed, setIsShiftPressed] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSessionEndedEarly, setIsSessionEndedEarly] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ saved: boolean; reason?: string } | null>(null);
  const [, setSessionToRestore] = useState<PausedSessionData | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isFrustrated, setIsFrustrated] = useState(false);
  const [pressedKeyId, setPressedKeyId] = useState<string | null>(null);
  const [wrongFlash, setWrongFlash] = useState<{ keyId: string; char: string; charIndex: number } | null>(null);
  const wrongFlashTimerRef = useRef<number | null>(null);

  const triggerWrongFlash = useCallback((rawKey: string, charIndex: number) => {
    const resolved = resolveKeyTarget(rawKey);
    const displayChar =
      rawKey === ' ' ? '␣' : rawKey === 'Enter' || rawKey === '\n' ? '↵' : rawKey === 'Tab' || rawKey === '\t' ? '⇥' : rawKey;
    if (wrongFlashTimerRef.current) window.clearTimeout(wrongFlashTimerRef.current);
    setWrongFlash({ keyId: resolved?.keyId || '', char: displayChar, charIndex });
    wrongFlashTimerRef.current = window.setTimeout(() => {
      setWrongFlash(null);
      wrongFlashTimerRef.current = null;
    }, 340);
  }, []);

  useEffect(() => {
    return () => {
      if (wrongFlashTimerRef.current) window.clearTimeout(wrongFlashTimerRef.current);
    };
  }, []);

  const blockOnErrorRef = useRef<DropdownRef>(null);
  const codeEditorRef = useRef<CodeEditorHandle>(null);

  const onPauseCallback = useCallback(() => requestFocusOnCode(), [requestFocusOnCode]);
  const onResumeCallback = useCallback(() => requestFocusOnCode(), [requestFocusOnCode]);

  const game = useTypingGame(snippet, blockOnErrorThreshold, {
    onPause: onPauseCallback,
    onResume: onResumeCallback,
  });

  const gameRef = useRef(game);
  useLayoutEffect(() => {
    gameRef.current = game;
  }, [game]);

  const nextChar = snippet[game.currentIndex] || '';
  const currentTarget = nextChar ? resolveKeyTarget(nextChar) : null;
  const progress = snippet.length > 0 ? Math.round((game.currentIndex / snippet.length) * 100) : 0;

  // Report meaningful practice (>=15% progress or completion) once per pool snippet
  useEffect(() => {
    if (progress >= 15 || game.isFinished) {
      markActiveSnippetPracticed();
    }
  }, [progress, game.isFinished, markActiveSnippetPracticed]);
  const activeQueueItem = practiceQueue[currentQueueIndex];

  const handleCopy = useCallback(async () => {
    const copyFallback = (text: string) => {
      try {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-9999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textArea);
        if (ok) {
          setIsCopied(true);
          setTimeout(() => setIsCopied(false), 1800);
          context?.showAlert('Snippet copied to clipboard', 'info');
        }
      } catch {
        context?.showAlert('Failed to copy snippet', 'error');
      }
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(snippet);
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 1800);
        context?.showAlert('Snippet copied to clipboard', 'info');
      } catch {
        copyFallback(snippet);
      }
    } else {
      copyFallback(snippet);
    }
  }, [snippet, context]);

  useEffect(() => {
    gameRef.current.reset();
    currentSessionId.current = Date.now().toString();
    requestFocusOnCode();
  }, [sessionResetKey, requestFocusOnCode]);

  const resetGame = useCallback(() => {
    gameRef.current.reset();
    currentSessionId.current = Date.now().toString();
    requestFocusOnCode();
  }, [requestFocusOnCode]);

  const togglePause = useCallback(() => {
    gameRef.current.togglePause();
    requestFocusOnCode();
  }, [requestFocusOnCode]);

  const handleSetupNew = useCallback(() => {
    setIsResultsModalOpen(false);
    setIsTargetedResultsModalOpen(false);
    openSetupModal();
  }, [openSetupModal]);

  const handleEndSession = useCallback(() => {
    try {
      setIsSessionEndedEarly(true);
      const currentStats = {
        wpm: gameRef.current.wpm,
        accuracy: gameRef.current.accuracy,
        errors: gameRef.current.errors,
        duration: gameRef.current.duration,
        errorMap: gameRef.current.errorMap,
        attemptMap: gameRef.current.attemptMap,
      };
      setLastStats(currentStats);

      const charsTyped = gameRef.current.currentIndex;
      const totalChars = snippet.length;
      const completionPercentage = totalChars > 0 ? (charsTyped / totalChars) * 100 : 0;
      const duration = gameRef.current.duration;
      const hasMinChars = charsTyped >= 20;
      const isComplete = completionPercentage >= 100;
      const hasGoodProgress = (completionPercentage >= 70 || charsTyped >= 150) && duration >= 10;

      if (hasMinChars && (isComplete || hasGoodProgress)) {
        addPracticeResult({
          id: currentSessionId.current,
          date: Date.now(),
          wpm: currentStats.wpm,
          accuracy: currentStats.accuracy,
          duration: currentStats.duration,
          errors: currentStats.errors,
          language: selectedLanguage.name,
          snippetLength: snippet.length,
          timestamp: Date.now(),
          linesTyped: gameRef.current.typedText.split('\n').length,
          errorMap: currentStats.errorMap,
          attemptMap: currentStats.attemptMap,
        });
        setSaveStatus({ saved: true });
      } else {
        const reason = !hasMinChars
          ? 'Not saved: fewer than 20 characters typed'
          : 'Not saved: duration under 10s or progress below 70%';
        setSaveStatus({ saved: false, reason });
      }
    } catch (error) {
      setSaveStatus({
        saved: false,
        reason: `Error saving session: ${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      setIsResultsModalOpen(true);
    }
  }, [addPracticeResult, selectedLanguage.name, snippet]);

  const handlePracticeSame = useCallback(() => {
    setIsResultsModalOpen(false);
    setIsTargetedResultsModalOpen(false);
    resetGame();
    requestFocusOnCode();
  }, [resetGame, requestFocusOnCode]);

  const handleNextSnippet = useCallback(() => {
    setIsResultsModalOpen(false);
    setIsTargetedResultsModalOpen(false);
    loadNextSnippetInQueue();
    currentSessionId.current = Date.now().toString();
    requestFocusOnCode();
  }, [loadNextSnippetInQueue, requestFocusOnCode]);

  useEffect(() => {
    const sessionResultJSON = localStorage.getItem('sessionResultToShow');
    if (sessionResultJSON) {
      localStorage.removeItem('sessionResultToShow');
      try {
        const finishedSession = JSON.parse(sessionResultJSON) as FinishedSessionData;
        setLastStats(finishedSession.stats);
        setIsSessionEndedEarly(finishedSession.isEarlyExit);
        setLastPracticeAction(finishedSession.lastPracticeAction);
        if (finishedSession.currentTargetedKeys?.length > 0) {
          setCurrentTargetedKeys(finishedSession.currentTargetedKeys);
          setIsTargetedResultsModalOpen(true);
        } else {
          setIsResultsModalOpen(true);
        }
      } catch {}
      return;
    }

    const continuedSessionJSON = localStorage.getItem('continuedSession');
    if (continuedSessionJSON) {
      localStorage.removeItem('continuedSession');
      try {
        const savedSession = JSON.parse(continuedSessionJSON) as PausedSessionData;
        restorePracticeSession?.(savedSession.context);
        setSessionToRestore(savedSession);
      } catch {}
    }
  }, [restorePracticeSession, setCurrentTargetedKeys, setLastPracticeAction]);

  useEffect(() => {
    if (game.isFinished && !hasSubmitted && !isResultsModalOpen && !isTargetedResultsModalOpen) {
      setHasSubmitted(true);
      const stats = {
        wpm: game.wpm,
        accuracy: game.accuracy,
        errors: game.errors,
        duration: game.duration,
        errorMap: game.errorMap,
        attemptMap: game.attemptMap,
      };
      setLastStats(stats);
      setIsSessionEndedEarly(false);

      let sessionLabel = selectedLanguage.name;
      if (practiceMode === 'error-training') sessionLabel = 'Error Practice';
      else if (practiceMode === 'targeted') sessionLabel = 'Targeted Practice';
      else if (practiceMode === 'general') sessionLabel = 'General Typing';

      let shouldSave = true;
      let reason = '';
      if (isCustomSession && (snippet.length < 150 || game.duration < 10)) {
        shouldSave = false;
        reason = 'Not saved: custom snippets require 150+ chars and 10s+ duration';
      }

      if (shouldSave) {
        addPracticeResult({
          id: currentSessionId.current,
          date: Date.now(),
          wpm: game.wpm,
          accuracy: game.accuracy,
          duration: game.duration,
          errors: game.errors,
          language: sessionLabel,
          snippetLength: snippet.length,
          timestamp: Date.now(),
          linesTyped: game.typedText.split('\n').length,
          errorMap: game.errorMap,
          attemptMap: game.attemptMap,
        });
        setSaveStatus({ saved: true });
      } else {
        setSaveStatus({ saved: false, reason });
      }

      if (currentTargetedKeys.length > 0) setIsTargetedResultsModalOpen(true);
      else setIsResultsModalOpen(true);
    } else if (!game.isFinished) {
      setHasSubmitted(false);
    }
  }, [
    game.isFinished,
    hasSubmitted,
    isResultsModalOpen,
    isTargetedResultsModalOpen,
    game.wpm,
    game.accuracy,
    game.errors,
    game.duration,
    game.errorMap,
    game.attemptMap,
    game.typedText,
    addPracticeResult,
    selectedLanguage.name,
    snippet.length,
    currentTargetedKeys,
    isCustomSession,
    practiceMode,
  ]);

  useEffect(() => {
    if (game.consecutiveErrors >= 10 && !isFrustrated && !game.isFinished) {
      setIsFrustrated(true);
      gameRef.current.pauseGame();
    }
  }, [game.consecutiveErrors, isFrustrated, game.isFinished]);

  const handleFrustrationRestart = useCallback(() => {
    setIsFrustrated(false);
    resetGame();
  }, [resetGame]);

  const handleShortcuts = useCallback(
    (e: KeyboardEvent) => {
      if (isResultsModalOpen || isTargetedResultsModalOpen || isSetupModalOpen || isFrustrated) return;
      if (e.altKey) {
        switch (e.key.toLowerCase()) {
          case 'c': e.preventDefault(); handleCopy(); break;
          case 'n': e.preventDefault(); handleSetupNew(); break;
          case 'e': e.preventDefault(); handleEndSession(); break;
          case 'r': e.preventDefault(); resetGame(); break;
          case 'p': e.preventDefault(); togglePause(); break;
          case 'g': e.preventDefault(); toggleHandGuide(); break;
          case 'b': {
            e.preventDefault();
            const idx = blockOnErrorOptions.findIndex((o) => o.value === blockOnErrorThreshold);
            const next = (idx + 1) % blockOnErrorOptions.length;
            setBlockOnErrorThreshold(blockOnErrorOptions[next].value);
            break;
          }
        }
      }
    },
    [
      isResultsModalOpen,
      isTargetedResultsModalOpen,
      isSetupModalOpen,
      isFrustrated,
      handleCopy,
      handleSetupNew,
      handleEndSession,
      resetGame,
      togglePause,
      toggleHandGuide,
      blockOnErrorThreshold,
      setBlockOnErrorThreshold,
    ]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleShortcuts);
    return () => window.removeEventListener('keydown', handleShortcuts);
  }, [handleShortcuts]);

  const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth < 768;

  useEffect(() => {
    const handleTypingInput = (e: KeyboardEvent) => {
      const currentGame = gameRef.current;
      if (
        isResultsModalOpen ||
        isTargetedResultsModalOpen ||
        isSetupModalOpen ||
        isFrustrated ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      ) {
        return;
      }
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      const key = e.key;
      if (key === 'Tab') e.preventDefault();
      if (typeof e.getModifierState === 'function') {
        setIsCapsLockOn(e.getModifierState('CapsLock'));
      }
      if (e.key === 'Shift') {
        setIsShiftPressed(true);
        setPressedKeyId(e.code === 'ShiftRight' ? 'ShiftRight' : 'ShiftLeft');
        return;
      }
      if (e.key === 'CapsLock') {
        // CapsLock keydown reports state before toggle on some browsers; sync immediately via keyup too
        return;
      }
      setIsShiftPressed(e.shiftKey);

      const isPrintable = key.length === 1;
      const isSpecialKey = ['Backspace', 'Enter', 'Tab'].includes(key);
      if (isPrintable || isSpecialKey) {
        e.preventDefault();
        let keyToProcess = key;
        if (isMobileViewport() && key === ' ' && snippet[currentGame.currentIndex] === '\t') {
          keyToProcess = 'Tab';
        }
        const resolved = resolveKeyTarget(keyToProcess);
        setPressedKeyId(resolved ? resolved.keyId : null);

        // Compare pressed key against expected char to flash the WRONG key on keyboard & codebox
        const expected = snippet[currentGame.currentIndex];
        const typedInputChar =
          keyToProcess === 'Enter' ? '\n' : keyToProcess === 'Tab' ? '\t' : keyToProcess.length === 1 ? keyToProcess : null;
        if (
          typedInputChar !== null &&
          expected !== undefined &&
          !currentGame.isFinished &&
          typedInputChar !== expected
        ) {
          triggerWrongFlash(keyToProcess, currentGame.currentIndex);
        }

        currentGame.handleKeyDown(keyToProcess);
        requestFocusOnCode();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (typeof e.getModifierState === 'function') {
        setIsCapsLockOn(e.getModifierState('CapsLock'));
      }
      if (e.key === 'Shift') {
        setIsShiftPressed(false);
      } else {
        setIsShiftPressed(e.shiftKey);
      }
      setPressedKeyId(null);
      if (
        !isResultsModalOpen &&
        !isTargetedResultsModalOpen &&
        !isSetupModalOpen &&
        !isFrustrated &&
        (e.key.length === 1 || ['Backspace', 'Enter', 'Tab'].includes(e.key))
      ) {
        soundManager.playKeyRelease(e.key);
      }
    };

    const clearPressedKey = () => {
      setPressedKeyId(null);
      setIsShiftPressed(false);
    };
    const handleVisibility = () => {
      if (document.hidden) clearPressedKey();
    };

    window.addEventListener('keydown', handleTypingInput);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearPressedKey);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('keydown', handleTypingInput);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearPressedKey);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isResultsModalOpen, isTargetedResultsModalOpen, isSetupModalOpen, isFrustrated, requestFocusOnCode, snippet]);

  // Ensure pressed/wrong flash state never stays stuck when paused or finished
  useEffect(() => {
    if (game.isPaused || game.isFinished) {
      setPressedKeyId(null);
      setWrongFlash(null);
    }
  }, [game.isPaused, game.isFinished]);

  const handleEditorValueChange = (newValue: string) => {
    const currentText = gameRef.current.typedText;
    if (newValue.length > currentText.length + 1) {
      const newChars = newValue.slice(currentText.length);
      for (const c of newChars) {
        const expectedIdx = gameRef.current.currentIndex;
        const expected = snippet[expectedIdx];
        const keyToPass = isMobileViewport() && c === ' ' && expected === '\t' ? 'Tab' : c;
        const checkChar = keyToPass === 'Tab' ? '\t' : keyToPass;
        if (expected !== undefined && checkChar !== expected) {
          triggerWrongFlash(keyToPass, expectedIdx);
        }
        gameRef.current.handleKeyDown(keyToPass);
      }
      requestFocusOnCode();
    } else if (newValue.length === currentText.length + 1) {
      const expectedIdx = gameRef.current.currentIndex;
      const expected = snippet[expectedIdx];
      let char = newValue.slice(-1);
      if (isMobileViewport() && char === ' ' && expected === '\t') {
        char = 'Tab';
      }
      const checkChar = char === 'Tab' ? '\t' : char;
      if (expected !== undefined && checkChar !== expected) {
        triggerWrongFlash(char, expectedIdx);
      }
      gameRef.current.handleKeyDown(char);
      requestFocusOnCode();
    } else if (newValue.length === currentText.length - 1) {
      gameRef.current.handleKeyDown('Backspace');
      requestFocusOnCode();
    }
  };

  const currentSizeIndex = FONT_SIZES.indexOf(fontSize);

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full max-w-[1280px] mx-auto px-3 sm:px-5 py-3 sm:py-4 gap-3">
      {/* Caps Lock Notice */}
      {isCapsLockOn && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 px-3 py-1.5 rounded-control bg-[var(--warning-soft)] border border-[var(--warning)] text-[var(--warning)] text-[12.5px] font-medium shrink-0"
        >
          <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2} />
          <span>Caps Lock is on</span>
        </div>
      )}

      {/* Telemetry Strip */}
      <div className="surface-card rounded-card overflow-hidden shrink-0">
        <StatsDisplay
          wpm={game.wpm}
          accuracy={game.accuracy}
          errors={game.errors}
          progress={progress}
          timer={game.duration}
        />
      </div>

      {/* Action Toolbar */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        {/* Desktop full controls */}
        <div className="hidden md:flex items-center flex-wrap gap-1.5">
          <Button onClick={handleSetupNew} variant="primary" size="sm" disabled={isSetupModalOpen} title="New snippet (Alt+N)" accessKey="n">
            <FileCode2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            New
          </Button>
          <Button onClick={resetGame} variant="secondary" size="sm" disabled={isSetupModalOpen} title="Reset (Alt+R)" accessKey="r">
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
            Reset
          </Button>
          <Button onClick={togglePause} variant="secondary" size="sm" disabled={isSetupModalOpen || game.isFinished} title={game.isPaused ? 'Resume (Alt+P)' : 'Pause (Alt+P)'} accessKey="p">
            {game.isPaused ? <Play className="w-3.5 h-3.5" strokeWidth={1.75} /> : <Pause className="w-3.5 h-3.5" strokeWidth={1.75} />}
            {game.isPaused ? 'Resume' : 'Pause'}
          </Button>
          <Button onClick={handleEndSession} variant="outline" size="sm" disabled={isSetupModalOpen || game.isFinished} title="End session (Alt+E)" accessKey="e">
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            End
          </Button>
          <Button onClick={handleCopy} variant="outline" size="sm" disabled={isSetupModalOpen || !snippet} title="Copy code (Alt+C)" accessKey="c">
            {isCopied ? <Check className="w-3.5 h-3.5 text-[var(--success)]" strokeWidth={2} /> : <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />}
            {isCopied ? 'Copied' : 'Copy'}
          </Button>
        </div>

        <div className="hidden md:flex items-center gap-1.5">
          <Dropdown
            ref={blockOnErrorRef}
            trigger={
              <Button variant="outline" size="sm" title="Block on error (Alt+B)" accessKey="b">
                <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.75} />
                Block: {blockOnErrorOptions.find((o) => o.value === blockOnErrorThreshold)?.label}
              </Button>
            }
          >
            {blockOnErrorOptions.map(({ label, value }) => (
              <DropdownItem
                key={value}
                onClick={() => {
                  setBlockOnErrorThreshold(value);
                  requestFocusOnCode();
                }}
                isActive={blockOnErrorThreshold === value}
              >
                {label}
              </DropdownItem>
            ))}
          </Dropdown>

          <Button
            variant={showHandGuide ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => {
              toggleHandGuide();
              requestFocusOnCode();
            }}
            aria-pressed={showHandGuide}
            title="Toggle finger guide (Alt+G)"
            disabled={isSetupModalOpen}
            accessKey="g"
          >
            <Hand className="w-3.5 h-3.5" strokeWidth={1.75} />
            Guide
          </Button>
        </div>

        {/* Mobile Purpose-Built Compact Action Bar */}
        <div className="flex md:hidden items-center gap-2 w-full">
          <Button
            onClick={handleSetupNew}
            variant="primary"
            size="md"
            disabled={isSetupModalOpen}
            className="flex-1 min-h-[40px]"
          >
            <FileCode2 className="w-4 h-4" strokeWidth={1.75} />
            New
          </Button>
          <Button
            onClick={togglePause}
            variant="secondary"
            size="icon"
            disabled={isSetupModalOpen || game.isFinished}
            aria-label={game.isPaused ? 'Resume session' : 'Pause session'}
            className="!w-10 !h-10"
          >
            {game.isPaused ? <Play className="w-4 h-4" strokeWidth={1.75} /> : <Pause className="w-4 h-4" strokeWidth={1.75} />}
          </Button>
          <Button
            onClick={resetGame}
            variant="secondary"
            size="icon"
            disabled={isSetupModalOpen}
            aria-label="Reset snippet"
            className="!w-10 !h-10"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
          </Button>
          <Button
            onClick={() => setIsMobileMenuOpen(true)}
            variant="outline"
            size="icon"
            disabled={isSetupModalOpen}
            aria-label="More practice options"
            className="!w-10 !h-10"
          >
            <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
          </Button>
        </div>

        <MobileActionMenu
          isOpen={isMobileMenuOpen}
          onClose={() => setIsMobileMenuOpen(false)}
          title="Practice options"
          items={[
            {
              label: 'End session',
              icon: <X className="w-4 h-4" strokeWidth={1.75} />,
              onClick: handleEndSession,
              disabled: isSetupModalOpen || game.isFinished,
              shortcut: 'Alt+E',
            },
            {
              label: isCopied ? 'Copied' : 'Copy snippet',
              icon: isCopied ? <Check className="w-4 h-4" strokeWidth={2} /> : <Copy className="w-4 h-4" strokeWidth={1.75} />,
              onClick: handleCopy,
              disabled: isSetupModalOpen || !snippet,
              shortcut: 'Alt+C',
            },
            {
              label: `Font size: ${fontSize.toUpperCase()} — larger`,
              icon: <Plus className="w-4 h-4" strokeWidth={1.75} />,
              onClick: increaseFontSize,
              disabled: currentSizeIndex >= FONT_SIZES.length - 1,
            },
            {
              label: `Font size: ${fontSize.toUpperCase()} — smaller`,
              icon: <Minus className="w-4 h-4" strokeWidth={1.75} />,
              onClick: decreaseFontSize,
              disabled: currentSizeIndex <= 0,
            },
            {
              label: showKeyboard ? 'Hide on-screen keyboard' : 'Show on-screen keyboard',
              icon: <KeyboardIcon className="w-4 h-4" strokeWidth={1.75} />,
              onClick: () => {
                toggleKeyboard();
                requestFocusOnCode();
              },
            },
            {
              label: showHandGuide ? 'Hide finger guide' : 'Show finger guide',
              icon: <Hand className="w-4 h-4" strokeWidth={1.75} />,
              onClick: () => {
                toggleHandGuide();
                requestFocusOnCode();
              },
              shortcut: 'Alt+G',
            },
            {
              label: `Error block: ${blockOnErrorOptions.find((o) => o.value === blockOnErrorThreshold)?.label}`,
              icon: <ShieldAlert className="w-4 h-4" strokeWidth={1.75} />,
              onClick: () => {
                const idx = blockOnErrorOptions.findIndex((o) => o.value === blockOnErrorThreshold);
                const next = (idx + 1) % blockOnErrorOptions.length;
                setBlockOnErrorThreshold(blockOnErrorOptions[next].value);
                requestFocusOnCode();
              },
              shortcut: 'Alt+B',
            },
          ]}
        />
      </div>

      {/* Mobile Finger Hint Pill (shared resolveKeyTarget mapping) */}
      {showHandGuide && (
        <div className={`shrink-0 ${showKeyboard ? 'sm:hidden' : ''}`}>
          <FingerHintPill
            target={currentTarget}
            isError={game.isError}
            isPaused={game.isPaused}
            isFinished={game.isFinished}
          />
        </div>
      )}

      {/* Main Editor + Optional Multi-File Queue */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-3 overflow-hidden">
        <CodeEditor
          ref={codeEditorRef}
          value={game.typedText}
          onValueChange={handleEditorValueChange}
          snippet={snippet}
          languageAlias={selectedLanguage.prismAlias}
          languageName={practiceMode === 'general' ? 'General' : selectedLanguage.name}
          fileName={activeQueueItem?.name}
          modeLabel={MODE_LABELS[practiceMode] || practiceMode}
          charStates={game.charStates}
          currentIndex={game.currentIndex}
          isError={game.isError}
          wrongChar={wrongFlash?.char || null}
          wrongCharIndex={wrongFlash?.charIndex ?? null}
          isLoading={isLoadingSnippet}
          loadingStatus={snippetStatus}
          snippetSource={snippetSource}
          loadingLabel={loadingLabel}
          onUseFallback={useFallbackNow}
          error={snippetError}
          isPaused={game.isPaused}
          disabled={isFrustrated}
          onRetry={() => fetchNewSnippet()}
          className="flex-1 min-h-0"
        />

        {practiceQueue.length > 1 && (
          <div className="hidden lg:flex flex-col w-60 shrink-0 min-h-0">
            <PracticeQueueSidebar />
          </div>
        )}
      </div>

      {/* Keyboard (shared 60-col CSS Grid with live Shift & CapsLock labels) */}
      {showKeyboard && (
        <div className="shrink-0 w-full hidden sm:block">
          <Keyboard
            activeKey={nextChar}
            pressedKeyId={pressedKeyId}
            wrongKeyId={wrongFlash?.keyId || null}
            isShiftPressed={isShiftPressed}
            isCapsLockOn={isCapsLockOn}
            showHandGuide={showHandGuide}
            isError={game.isError}
            isPaused={game.isPaused}
            isFinished={game.isFinished}
          />
        </div>
      )}

      {/* Fixed-height single-line footer bar — zero layout shift when toggling Guide */}
      <div className="hidden lg:flex h-7 items-center justify-center gap-4 text-[11.5px] text-[var(--text-muted)] shrink-0">
        {showKeyboard && showHandGuide ? (
          <>
            {[
              { label: 'Pinky', color: 'var(--zone-pinky-dot)', active: currentTarget?.fingerId.endsWith('pinky') },
              { label: 'Ring', color: 'var(--zone-ring-dot)', active: currentTarget?.fingerId.endsWith('ring') },
              { label: 'Middle', color: 'var(--zone-middle-dot)', active: currentTarget?.fingerId.endsWith('middle') },
              { label: 'Index', color: 'var(--zone-index-dot)', active: currentTarget?.fingerId.endsWith('index') },
              { label: 'Thumb', color: 'var(--zone-thumb-dot)', active: currentTarget?.fingerId.endsWith('thumb') },
            ].map((item) => (
              <span
                key={item.label}
                className={`inline-flex items-center gap-1.5 ${
                  item.active ? 'text-[var(--text-primary)] font-semibold' : ''
                }`}
              >
                <span
                  className={`rounded-full ${item.active ? 'w-2.5 h-2.5' : 'w-2 h-2 opacity-80'}`}
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </span>
            ))}
            {currentTarget && !game.isPaused && !game.isFinished && (
              <span className="font-mono text-[var(--text-primary)] font-medium pl-2 border-l border-[var(--border-hairline)]">
                {currentTarget.needsShift && currentTarget.shiftFingerId
                  ? `Shift + ${currentTarget.fingerLabel}`
                  : currentTarget.fingerLabel}
              </span>
            )}
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <Keycap>Alt</Keycap> hold for shortcuts
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Keycap>Tab</Keycap> indent
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Keycap>↵</Keycap> newline
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Keycap>Esc</Keycap> close modal
            </span>
          </>
        )}
      </div>

      <ResultsModal
        isOpen={isResultsModalOpen}
        title={isSessionEndedEarly ? 'Session ended' : 'Session complete'}
        onClose={() => {
          if (isSessionEndedEarly) {
            setIsResultsModalOpen(false);
            requestFocusOnCode();
          } else {
            handlePracticeSame();
          }
        }}
        onPracticeSame={handlePracticeSame}
        onNewSnippet={handleSetupNew}
        onViewProgress={() => {
          setIsResultsModalOpen(false);
          navigateTo('dashboard');
        }}
        isCustomSession={isCustomSession}
        lastPracticeAction={lastPracticeAction}
        stats={lastStats}
        isEarlyExit={isSessionEndedEarly}
        onNextSnippet={handleNextSnippet}
        hasNextSnippet={practiceQueue.length > 1 && currentQueueIndex < practiceQueue.length - 1}
        sessionErrorMap={lastStats.errorMap}
        sessionAttemptMap={lastStats.attemptMap}
        saveStatus={saveStatus}
      />

      <TargetedResultsModal
        isOpen={isTargetedResultsModalOpen}
        onClose={() => {
          setIsTargetedResultsModalOpen(false);
          requestFocusOnCode();
        }}
        stats={lastStats}
        onPracticeAgain={handlePracticeSame}
        onReturnToDashboard={() => {
          setIsTargetedResultsModalOpen(false);
          navigateTo('dashboard');
        }}
        sessionErrorMap={lastStats.errorMap}
        sessionAttemptMap={lastStats.attemptMap}
      />

      <FrustrationModal isOpen={isFrustrated} onRestart={handleFrustrationRestart} />
    </div>
  );
};

export default PracticePage;
