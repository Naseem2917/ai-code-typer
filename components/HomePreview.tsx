import React, { useState, useRef, useMemo } from 'react';
import { RotateCcw, ArrowRight } from 'lucide-react';

interface SampleSnippet {
  id: string;
  label: string;
  filename: string;
  code: string;
}

const PREVIEW_SAMPLES: SampleSnippet[] = [
  {
    id: 'python',
    label: 'Python',
    filename: 'debounce.py',
    code: `def filter_errors(items, limit=5):\n    ranked = sorted(items, key=lambda x: -x["rate"])\n    return [item["key"] for item in ranked[:limit]]`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    filename: 'metrics.ts',
    code: `export function calcWpm(chars: number, sec: number): number {\n  if (sec <= 0) return 0;\n  return Math.round((chars / 5) / (sec / 60));\n}`,
  },
  {
    id: 'go',
    label: 'Go',
    filename: 'stats.go',
    code: `func accuracy(total, errors int) float64 {\n    if total == 0 { return 100 }\n    return float64(total-errors) / float64(total) * 100\n}`,
  },
  {
    id: 'rust',
    label: 'Rust',
    filename: 'session.rs',
    code: `pub fn is_valid(chars: usize, secs: u64) -> bool {\n    chars >= 20 && secs >= 10\n}`,
  },
];

interface HomePreviewProps {
  onLaunchLanguage: (languageId: string) => void;
}

export const HomePreview: React.FC<HomePreviewProps> = ({ onLaunchLanguage }) => {
  const [activeId, setActiveId] = useState<string>('typescript');
  const [typed, setTyped] = useState<string>('');
  const [isFocused, setIsFocused] = useState<boolean>(false);
  const [startTime, setStartTime] = useState<number | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const sample = useMemo(
    () => PREVIEW_SAMPLES.find((s) => s.id === activeId) || PREVIEW_SAMPLES[1],
    [activeId]
  );

  const lines = useMemo(() => {
    const result: { number: number; chars: { ch: string; idx: number }[] }[] = [];
    let current: { ch: string; idx: number }[] = [];
    let lineNum = 1;
    for (let i = 0; i < sample.code.length; i++) {
      const ch = sample.code[i];
      current.push({ ch, idx: i });
      if (ch === '\n') {
        result.push({ number: lineNum++, chars: current });
        current = [];
      }
    }
    if (current.length > 0) {
      result.push({ number: lineNum, chars: current });
    }
    return result;
  }, [sample.code]);

  const errorsCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] !== sample.code[i]) count++;
    }
    return count;
  }, [typed, sample.code]);

  const accuracy =
    typed.length === 0
      ? 100
      : Math.max(0, Math.round(((typed.length - errorsCount) / typed.length) * 100));

  const wpm = useMemo(() => {
    if (!startTime || typed.length < 3) return 0;
    const elapsedMin = Math.max((Date.now() - startTime) / 60000, 0.02);
    return Math.round(typed.length / 5 / elapsedMin);
  }, [startTime, typed.length]);

  const isComplete = typed.length >= sample.code.length;

  const handleSelectLanguage = (id: string) => {
    setActiveId(id);
    setTyped('');
    setStartTime(null);
  };

  const handleReset = () => {
    setTyped('');
    setStartTime(null);
    inputRef.current?.focus();
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const next = e.target.value.slice(0, sample.code.length);
    if (!startTime && next.length > 0) {
      setStartTime(Date.now());
    }
    setTyped(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      if (!startTime) setStartTime(Date.now());
      setTyped((prev) => (prev + '  ').slice(0, sample.code.length));
    }
  };

  return (
    <div
      className={`surface-card rounded-panel overflow-hidden transition-[border-color] duration-150 ${
        isFocused ? 'border-[var(--accent)]' : 'border-[var(--border-hairline)]'
      }`}
      onClick={() => inputRef.current?.focus()}
    >
      {/* Editor Top Chrome */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
          {PREVIEW_SAMPLES.map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectLanguage(item.id);
                }}
                className={`px-2.5 py-1 rounded-[6px] text-[12px] font-medium whitespace-nowrap btn-press shrink-0 ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-card'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleReset();
          }}
          aria-label="Reset preview snippet"
          title="Reset preview"
          className="w-7 h-7 flex items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] btn-press shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>

      {/* Sub-header filename + live telemetry */}
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-[var(--border-hairline)] text-[11.5px] font-mono text-[var(--text-muted)]">
        <span className="truncate">{sample.filename}</span>
        <div className="flex items-center gap-3 shrink-0 tabular-nums">
          <span>
            WPM <strong className="text-[var(--text-primary)] font-medium">{wpm}</strong>
          </span>
          <span>
            Acc <strong className="text-[var(--text-primary)] font-medium">{accuracy}%</strong>
          </span>
        </div>
      </div>

      {/* Interactive Code Surface */}
      <div className="relative px-3 sm:px-4 py-4 font-mono code-no-ligatures text-[12.5px] sm:text-[13.5px] leading-[1.75] min-h-[156px] cursor-text overflow-x-auto">
        <textarea
          ref={inputRef}
          id="home-preview-input"
          name="home-preview-input"
          value={typed}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          aria-label="Interactive code typing preview"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className="absolute inset-0 opacity-0 w-full h-full resize-none cursor-text"
        />
        {lines.map((line) => (
          <div key={line.number} className="flex min-w-max">
            <span
              className="w-6 sm:w-7 pr-3 text-right text-[var(--text-muted)] opacity-60 select-none shrink-0 tabular-nums"
              aria-hidden="true"
            >
              {line.number}
            </span>
            <span className="whitespace-pre">
              {line.chars.map(({ ch, idx }) => {
                const isCurrent = idx === typed.length;
                const isTyped = idx < typed.length;
                const isCorrect = isTyped && typed[idx] === ch;
                const isWrong = isTyped && typed[idx] !== ch;

                const colorClass = isCorrect
                  ? 'text-[var(--syn-typed-correct)]'
                  : isWrong
                  ? 'text-[var(--danger)] bg-[var(--danger-soft)] rounded-[2px]'
                  : 'text-[var(--text-muted)]';

                return (
                  <span key={idx} className="relative">
                    {isCurrent && (
                      <span
                        className={`absolute left-0 top-[1px] bottom-[1px] w-[2px] bg-[var(--syn-caret)] rounded-full ${
                          isFocused ? 'animate-blink' : 'opacity-60'
                        }`}
                      />
                    )}
                    <span className={colorClass}>
                      {ch === '\n' ? (isWrong ? '↵' : ' ') : ch}
                    </span>
                  </span>
                );
              })}
            </span>
          </div>
        ))}
      </div>

      {/* Preview Footer */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[var(--bg-subtle)] border-t border-[var(--border-hairline)]">
        <span className="text-[12px] text-[var(--text-muted)] truncate">
          {isComplete
            ? `Completed at ${wpm} WPM · ${accuracy}% accuracy`
            : isFocused
            ? 'Type to test live feedback'
            : 'Click code above to try typing'}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onLaunchLanguage(activeId);
          }}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)] hover:opacity-80 whitespace-nowrap shrink-0 btn-press"
        >
          Open {sample.label}
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
};
