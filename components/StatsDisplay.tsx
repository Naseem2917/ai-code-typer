import React from 'react';

interface StatsDisplayProps {
  wpm: number;
  accuracy: number;
  errors: number;
  progress?: number;
  timer?: number;
  duration?: number;
}

const formatDuration = (totalSeconds: number): string => {
  if (isNaN(totalSeconds) || totalSeconds < 0) return '0:00';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

const StatsDisplay: React.FC<StatsDisplayProps> = ({
  wpm,
  accuracy,
  errors,
  progress = 0,
  timer,
  duration,
}) => {
  const timeValue = timer !== undefined ? timer : duration || 0;
  const items = [
    { label: 'WPM', value: String(wpm), tone: 'text-[var(--accent)]' },
    { label: 'Accuracy', value: `${accuracy.toFixed(1)}%`, tone: 'text-[var(--text-primary)]' },
    { label: 'Errors', value: String(errors), tone: errors > 0 ? 'text-[var(--danger)]' : 'text-[var(--text-primary)]' },
    { label: 'Time', value: formatDuration(timeValue), tone: 'text-[var(--text-primary)]' },
    { label: 'Progress', value: `${progress}%`, tone: 'text-[var(--text-secondary)]', hideMobile: true },
  ];

  return (
    <div className="relative">
      <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 sm:gap-4 px-3 sm:px-4 py-2.5 sm:py-3">
        {items.map((item) => (
          <div
            key={item.label}
            className={`flex flex-col gap-0.5 min-w-0 ${item.hideMobile ? 'hidden sm:flex' : ''}`}
          >
            <span className="text-[11px] font-medium text-[var(--text-muted)] leading-none">
              {item.label}
            </span>
            <span
              className={`font-mono tabular-nums text-[17px] sm:text-[21px] font-medium leading-tight tracking-[-0.02em] truncate ${item.tone}`}
            >
              {item.value}
            </span>
          </div>
        ))}
      </div>
      {/* Thin precision progress hairline */}
      <div className="h-[2px] w-full bg-[var(--bg-subtle)] overflow-hidden">
        <div
          className="h-full bg-[var(--accent)] transition-[transform] duration-150 origin-left"
          style={{ transform: `scaleX(${Math.max(0, Math.min(100, progress)) / 100})` }}
        />
      </div>
    </div>
  );
};

export default StatsDisplay;
