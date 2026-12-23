import React from 'react';

interface StatProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
  framed?: boolean;
  className?: string;
}

export const Stat: React.FC<StatProps> = ({
  label,
  value,
  hint,
  tone = 'default',
  framed = false,
  className = '',
}) => {
  const toneClass = {
    default: 'text-[var(--text-primary)]',
    accent: 'text-[var(--accent)]',
    success: 'text-[var(--success)]',
    warning: 'text-[var(--warning)]',
    danger: 'text-[var(--danger)]',
  }[tone];

  return (
    <div
      className={`flex flex-col gap-1 min-w-0 ${
        framed ? 'surface-card rounded-card px-4 py-3.5' : ''
      } ${className}`}
    >
      <span className="text-[12px] font-medium text-[var(--text-muted)] truncate">
        {label}
      </span>
      <span
        className={`font-mono tabular-nums text-[22px] sm:text-[26px] font-medium leading-none tracking-[-0.02em] ${toneClass}`}
      >
        {value}
      </span>
      {hint && (
        <span className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
          {hint}
        </span>
      )}
    </div>
  );
};
