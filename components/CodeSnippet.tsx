import React, { useState, useEffect, useContext } from 'react';
import { CharState } from '../hooks/useTypingGame';
import { AppContext } from '../context/AppContext';

declare const Prism: any;

interface CodeSnippetProps {
  code: string;
  languageAlias: string;
  charStates?: CharState[];
  currentIndex?: number;
  isError?: boolean;
  wrongChar?: string | null;
  wrongCharIndex?: number | null;
  cursorRef?: React.RefObject<HTMLSpanElement | null>;
}

interface HighlightedChar {
  char: string;
  classNames: string[];
  originalIndex: number;
}

interface LogicalLine {
  chars: HighlightedChar[];
  lineNumber: number;
}

const mapPrismClasses = (rawClasses: string[]): string => {
  const mapped: string[] = ['syn-token'];
  for (const cls of rawClasses) {
    if (cls !== 'token') mapped.push(cls);
  }
  return mapped.join(' ');
};

const CodeSnippet: React.FC<CodeSnippetProps> = ({
  code,
  charStates,
  currentIndex,
  languageAlias,
  isError,
  wrongChar = null,
  wrongCharIndex = null,
  cursorRef,
}) => {
  const [logicalLines, setLogicalLines] = useState<LogicalLine[]>([{ chars: [], lineNumber: 1 }]);
  const [prismLoadTick, setPrismLoadTick] = useState(0);
  const context = useContext(AppContext);
  if (!context) throw new Error('AppContext not found');
  const { fontSize } = context;

  const isInteractive = charStates !== undefined && currentIndex !== undefined;

  const fontSizeClass = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg',
    xl: 'text-xl',
  }[fontSize];

  // Dynamically load missing Prism grammar (e.g., typescript, python, rust, go)
  useEffect(() => {
    if (
      languageAlias &&
      languageAlias !== 'text' &&
      typeof Prism !== 'undefined' &&
      !Prism.languages[languageAlias] &&
      Prism.plugins?.autoloader?.loadLanguages
    ) {
      Prism.plugins.autoloader.loadLanguages(languageAlias, () => {
        setPrismLoadTick((t) => t + 1);
      });
    }
  }, [languageAlias]);

  useEffect(() => {
    const highlightedChars: HighlightedChar[] = [];
    if (code && languageAlias && typeof Prism !== 'undefined' && Prism.languages[languageAlias]) {
      try {
        const tokens = Prism.tokenize(code, Prism.languages[languageAlias]);
        let charIndex = 0;

        const processTokenStream = (tokenStream: (string | any)[]) => {
          for (const token of tokenStream) {
            if (typeof token === 'string') {
              for (const char of token) {
                highlightedChars.push({
                  char,
                  classNames: ['token', 'plain'],
                  originalIndex: charIndex++,
                });
              }
            } else {
              const classNames = ['token', token.type];
              if (token.alias) {
                const aliases = Array.isArray(token.alias) ? token.alias : [token.alias];
                classNames.push(...aliases);
              }
              if (typeof token.content === 'string') {
                for (const char of token.content) {
                  highlightedChars.push({ char, classNames, originalIndex: charIndex++ });
                }
              } else if (Array.isArray(token.content)) {
                processTokenStream(token.content);
              }
            }
          }
        };

        processTokenStream(tokens);

        if (highlightedChars.map((c) => c.char).join('') !== code) {
          throw new Error('Tokenization content mismatch.');
        }
      } catch {
        highlightedChars.length = 0;
        highlightedChars.push(
          ...code.split('').map((char, index) => ({
            char,
            classNames: ['token', 'plain'],
            originalIndex: index,
          }))
        );
      }
    } else {
      highlightedChars.push(
        ...code.split('').map((char, index) => ({
          char,
          classNames: ['token', 'plain'],
          originalIndex: index,
        }))
      );
    }

    const newLogicalLines: LogicalLine[] = [];
    if (code) {
      let currentLineChars: HighlightedChar[] = [];
      let lineCounter = 1;
      for (const charInfo of highlightedChars) {
        currentLineChars.push(charInfo);
        if (charInfo.char === '\n') {
          newLogicalLines.push({ chars: currentLineChars, lineNumber: lineCounter++ });
          currentLineChars = [];
        }
      }
      if (currentLineChars.length > 0) {
        newLogicalLines.push({ chars: currentLineChars, lineNumber: lineCounter });
      }
      if (newLogicalLines.length === 0) {
        newLogicalLines.push({ chars: [], lineNumber: 1 });
      }
    } else {
      newLogicalLines.push({ chars: [], lineNumber: 1 });
    }
    setLogicalLines(newLogicalLines);
  }, [code, languageAlias, prismLoadTick]);

  const renderChar = (charInfo: HighlightedChar) => {
    const index = charInfo.originalIndex;
    const isCurrentChar = isInteractive && index === currentIndex;
    const isNewline = charInfo.char === '\n';
    let state = CharState.Idle;
    let charClassName = '';

    if (isInteractive) {
      if (index < currentIndex!) {
        state = charStates![index];
        switch (state) {
          case CharState.Correct:
            charClassName = 'text-[var(--text-primary)]';
            break;
          case CharState.Incorrect:
            charClassName = 'text-[var(--danger)] bg-[var(--danger-soft)] rounded-[2px]';
            break;
          case CharState.Warning:
            charClassName = 'text-[var(--warning)] bg-[var(--warning-soft)] rounded-[2px]';
            break;
          default:
            charClassName = `${mapPrismClasses(charInfo.classNames)} opacity-55`;
            break;
        }
      } else {
        // Preserve syntax highlighting on untyped code at subdued contrast so typed text stands out
        charClassName = `${mapPrismClasses(charInfo.classNames)} opacity-60`;
      }
    } else {
      charClassName = mapPrismClasses(charInfo.classNames);
    }

    const isErrorState =
      (isInteractive && index < currentIndex! && state === CharState.Incorrect) ||
      (isInteractive && isCurrentChar && isError);

    return (
      <span
        key={index}
        ref={isCurrentChar ? cursorRef : undefined}
        className="relative inline"
      >
        {isInteractive && isCurrentChar && !isError && (
          <span
            className="absolute top-[1px] left-0 w-[2px] h-[1.15em] bg-[var(--syn-caret)] animate-blink rounded-full pointer-events-none"
            aria-hidden="true"
          />
        )}
        {isInteractive && wrongChar && index === wrongCharIndex && (
          <span
            className="absolute -top-6 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface)] text-[var(--danger)] border border-[var(--danger)] font-mono text-[11px] font-semibold leading-none shadow-sm pointer-events-none select-none z-20 animate-fade-in"
            aria-hidden="true"
          >
            {wrongChar}
          </span>
        )}
        <span
          className={`${charClassName} ${
            isInteractive && isCurrentChar && isError
              ? '!opacity-100 bg-[var(--danger-soft)] text-[var(--danger)] rounded-[2px]'
              : ''
          }`}
        >
          {isNewline ? (
            <span
              className={`inline-block w-[0.8em] text-center select-none ${
                isErrorState
                  ? 'text-[var(--danger)] bg-[var(--danger-soft)] rounded-[2px]'
                  : 'opacity-0'
              }`}
              aria-hidden={!isErrorState}
            >
              ↵
            </span>
          ) : (
            charInfo.char
          )}
        </span>
      </span>
    );
  };

  return (
    <div className={`font-mono code-no-ligatures [tab-size:4] typography-boost ${fontSizeClass}`}>
      {logicalLines.map(({ chars, lineNumber }, lineIndex) => {
        const isBlankLine = chars.length === 1 && chars[0].char === '\n';
        const isLastLine = lineIndex === logicalLines.length - 1;
        const showCursorAtEnd =
          isLastLine && isInteractive && currentIndex === code.length && code.length > 0;

        return (
          <div key={lineIndex} className="flex items-start min-w-0">
            <div
              className="text-right pr-3 sm:pr-4 text-[var(--text-muted)] opacity-55 select-none shrink-0 w-8 sm:w-11 tabular-nums text-[0.85em] pt-[0.08em]"
              aria-hidden="true"
            >
              {lineNumber}
            </div>
            <div className="flex-1 min-w-0 whitespace-pre-wrap break-all sm:break-words">
              {chars.map(renderChar)}
              {isBlankLine && <span className="opacity-0 select-none">&nbsp;</span>}
              {showCursorAtEnd && (
                <span ref={cursorRef} className="relative inline-block w-0">
                  {'\u200b'}
                  <span
                    className={`absolute top-[1px] left-0 h-[1.15em] rounded-full ${
                      isError
                        ? 'w-[6px] bg-[var(--danger-soft)] border border-[var(--danger)]'
                        : 'w-[2px] bg-[var(--syn-caret)] animate-blink'
                    }`}
                  />
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default CodeSnippet;
