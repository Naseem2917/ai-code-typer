import React, { useRef, useEffect, useState } from 'react';
import { AlertTriangle, Pause, RotateCcw, Zap } from 'lucide-react';
import CodeSnippet from './CodeSnippet';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import SkeletonLoader from './SkeletonLoader';
import { CharState } from '../hooks/useTypingGame';

interface CodeEditorProps {
  value: string;
  onValueChange: (value: string) => void;
  snippet: string;
  languageAlias: string;
  languageName?: string;
  fileName?: string;
  modeLabel?: string;
  charStates: CharState[];
  currentIndex: number;
  isError: boolean;
  wrongChar?: string | null;
  wrongCharIndex?: number | null;
  isLoading: boolean;
  loadingStatus?: 'idle' | 'loading' | 'slow' | 'fallback';
  loadingLabel?: string;
  snippetSource?: 'pool' | 'ai' | 'local' | 'fallback' | null;
  onUseFallback?: () => void;
  error: string | null;
  isPaused: boolean;
  disabled?: boolean;
  onRetry: () => void;
  className?: string;
}

export interface CodeEditorHandle {
  focus: () => void;
}

// Only treat real touch-first devices (no fine pointer / hover) as touch input.
// Prevents narrow desktop Chrome windows from focusing the hidden <textarea>,
// which would trigger Windows' "Show text suggestions when typing on the physical keyboard" popup.
const isTouchInputDevice = () => {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const noHover = window.matchMedia('(hover: none)').matches;
  return coarse && noHover;
};

export const CodeEditorComponent = React.forwardRef<CodeEditorHandle, CodeEditorProps>(
  (
    {
      value,
      onValueChange,
      snippet,
      languageAlias,
      languageName,
      fileName,
      modeLabel,
      charStates,
      currentIndex,
      isError,
      wrongChar = null,
      wrongCharIndex = null,
      isLoading,
      loadingStatus = 'idle',
      loadingLabel = '',
      snippetSource = null,
      onUseFallback,
      error,
      isPaused,
      disabled = false,
      onRetry,
      className = '',
    },
    ref
  ) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const cursorRef = useRef<HTMLSpanElement | null>(null);
    const lastCursorLineTopRef = useRef<number | null>(null);
    const [isFocused, setIsFocused] = useState(false);

    // Visual Viewport API — smoothly adapt editor height when mobile soft keyboard opens
    const [viewportHeight, setViewportHeight] = useState<number | null>(() => {
      if (typeof window !== 'undefined' && window.visualViewport) {
        return window.visualViewport.height;
      }
      return null;
    });

    useEffect(() => {
      if (typeof window === 'undefined' || !window.visualViewport) return;
      const handleViewportResize = () => {
        if (window.visualViewport) {
          setViewportHeight(window.visualViewport.height);
        }
      };
      window.visualViewport.addEventListener('resize', handleViewportResize);
      window.visualViewport.addEventListener('scroll', handleViewportResize);
      return () => {
        window.visualViewport?.removeEventListener('resize', handleViewportResize);
        window.visualViewport?.removeEventListener('scroll', handleViewportResize);
      };
    }, []);

    // Only focus hidden textarea on touch/mobile devices.
    // On desktop physical keyboards, PracticePage captures keys globally via window 'keydown',
    // preventing Windows' "Show text suggestions when typing on the physical keyboard" popup.
    const focusInputIfNeeded = () => {
      if (isTouchInputDevice()) {
        textareaRef.current?.focus();
      }
    };

    React.useImperativeHandle(ref, () => ({
      focus: focusInputIfNeeded,
    }));

    useEffect(() => {
      if (!isLoading && !error && !isPaused && !disabled) {
        focusInputIfNeeded();
      }
    }, [isLoading, error, isPaused, disabled]);

    // Reset vertical scroll guard when snippet changes
    useEffect(() => {
      lastCursorLineTopRef.current = null;
    }, [snippet]);

    // Vertical-only auto-scroll: only scroll when cursor moves to a DIFFERENT line
    // (prevents mobile last-line 1-line up/down jitter on every character typed)
    useEffect(() => {
      const cursor = cursorRef.current;
      if (!cursor || isPaused || isLoading) return;
      const lineTop = cursor.offsetTop;
      if (lastCursorLineTopRef.current !== null && Math.abs(lineTop - lastCursorLineTopRef.current) < 4) {
        return;
      }
      lastCursorLineTopRef.current = lineTop;
      cursor.scrollIntoView({ behavior: isTouchInputDevice() ? 'auto' : 'smooth', block: 'nearest' });
    }, [currentIndex, isPaused, isLoading]);

    const handleContainerClick = () => {
      if (!disabled) {
        if (isTouchInputDevice()) {
          textareaRef.current?.focus();
        } else {
          textareaRef.current?.blur();
          setIsFocused(true);
        }
      }
    };

    return (
      <div
        className={`relative flex flex-col min-h-0 w-full ${className}`}
        onClick={handleContainerClick}
        style={
          isTouchInputDevice() && viewportHeight
            ? { maxHeight: `${viewportHeight}px`, transition: 'max-height 0.25s ease-out' }
            : undefined
        }
      >
        {/* Hidden Textarea for Mobile Soft Keyboard Input Only */}
        <textarea
          ref={textareaRef}
          id="code-typing-input"
          name="code-typing-input"
          className="absolute opacity-0 w-px h-px p-0 m-0 border-0 -z-10 pointer-events-none"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          disabled={disabled}
          autoComplete="new-password"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          data-gramm="false"
          data-lpignore="true"
          aria-label="Code typing input"
          tabIndex={-1}
        />

        <Card
          className={`flex-1 flex flex-col overflow-hidden min-h-[190px] sm:min-h-[220px] rounded-panel transition-[border-color] duration-150 ${
            isError
              ? 'border-[var(--danger)]'
              : isFocused
              ? 'border-[var(--border-strong)]'
              : 'border-[var(--border-hairline)]'
          }`}
        >
          {/* Editor Chrome Header */}
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] shrink-0 text-[12px] font-mono">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[var(--text-primary)] font-medium truncate">
                {fileName || languageName || languageAlias || 'snippet'}
              </span>
              {modeLabel && (
                <span className="hidden sm:inline-block px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-muted)]">
                  {modeLabel}
                </span>
              )}
              {snippetSource && snippet.length > 0 && !isLoading && (
                <span
                  title={
                    snippetSource === 'pool'
                      ? 'Served instantly from D1 shared cache'
                      : snippetSource === 'ai'
                      ? 'Freshly generated by AI'
                      : snippetSource === 'local'
                      ? 'Generated locally in browser (0ms)'
                      : 'Curated starter fallback snippet'
                  }
                  className="px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[10.5px] font-medium text-[var(--text-muted)] shrink-0"
                >
                  {snippetSource === 'pool'
                    ? 'Cached'
                    : snippetSource === 'ai'
                    ? 'AI'
                    : snippetSource === 'local'
                    ? 'Local'
                    : 'Starter'}
                </span>
              )}
            </div>
            <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
              {snippet.length > 0 ? `${currentIndex} / ${snippet.length} chars` : 'Ready'}
            </span>
          </div>

          {/* Code Body Wrapper — holds centered floating Pause overlay with zero clipping */}
          <div className="relative flex-1 min-h-[150px] flex flex-col">
            {isPaused && (
              <div
                className="absolute inset-0 z-20 flex items-center justify-center p-3 pointer-events-none animate-fade-in"
                style={{ backgroundColor: 'rgba(0, 0, 0, 0.28)' }}
              >
                <div className="px-5 py-3 rounded-card bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-popover text-center whitespace-nowrap">
                  <div className="flex items-center justify-center gap-2 text-[14.5px] font-semibold text-[var(--text-primary)]">
                    <Pause className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={2} />
                    <span>Paused</span>
                  </div>
                  <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                    Press any key to resume
                  </p>
                </div>
              </div>
            )}

            {/* Scrollable Code Area (no CSS scroll-smooth to avoid fighting scrollIntoView) */}
            <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 pt-4 sm:pt-5 pb-16 cursor-text">
              {isLoading ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                    <div className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
                      <span className="inline-block w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
                      <span>
                        {loadingStatus === 'slow'
                          ? 'Taking longer than usual…'
                          : loadingLabel
                            ? `Preparing ${loadingLabel} snippet…`
                            : 'Preparing snippet…'}
                      </span>
                    </div>
                    {loadingStatus === 'slow' && onUseFallback && (
                      <Button onClick={onUseFallback} variant="secondary" size="sm">
                        <Zap className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Use instant snippet
                      </Button>
                    )}
                  </div>
                  <SkeletonLoader />
                </div>
              ) : error ? (
                <div className="flex flex-col items-center justify-center min-h-[200px] text-center p-6 animate-fade-in">
                  <AlertTriangle className="w-8 h-8 text-[var(--danger)] mb-3" strokeWidth={1.75} />
                  <p className="text-[14px] text-[var(--text-secondary)] max-w-md mb-4">{error}</p>
                  <Button onClick={onRetry} variant="primary" size="sm">
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Try again
                  </Button>
                </div>
              ) : snippet ? (
                <CodeSnippet
                  code={snippet}
                  languageAlias={languageAlias}
                  charStates={charStates}
                  currentIndex={currentIndex}
                  isError={isError}
                  wrongChar={wrongChar}
                  wrongCharIndex={wrongCharIndex}
                  cursorRef={cursorRef}
                />
              ) : (
                <div className="flex items-center justify-center min-h-[180px] text-[14px] text-[var(--text-muted)]">
                  Select a language and generate a snippet to start typing.
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>
    );
  }
);

export const CodeEditor = React.memo(CodeEditorComponent);
CodeEditor.displayName = 'CodeEditor';
