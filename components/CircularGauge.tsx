import React from 'react';

interface CircularGaugeProps {
    value: number;
    max: number;
    label: string;
    suffix?: string;
    sublabel?: string;
    color: 'accent' | 'success' | 'warning' | 'danger' | 'neutral';
    size?: number;
}

/**
 * Circular Progress Gauge Component
 *
 * Uses CSS variable tokens for separate Light/Dark theming, tabular monospace
 * numerals, and crisp stroke proportions.
 */
export const CircularGauge: React.FC<CircularGaugeProps> = ({
    value,
    max,
    label,
    suffix = '',
    sublabel,
    color,
    size = 104,
}) => {
    const safeMax = max > 0 ? max : 100;
    const clampedValue = Number.isFinite(value) ? Math.max(0, value) : 0;
    const percentage = Math.min((clampedValue / safeMax) * 100, 100);
    const radius = 40;
    const circumference = 2 * Math.PI * radius;
    const dashLength = (percentage / 100) * circumference;

    const strokeVar = {
        accent: 'var(--accent)',
        success: 'var(--success)',
        warning: 'var(--warning)',
        danger: 'var(--danger)',
        neutral: 'var(--text-secondary)',
    }[color];

    return (
        <div className="flex flex-col items-center gap-1.5">
            <div
                className="relative"
                style={{ width: `${size}px`, height: `${size}px` }}
            >
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                    {/* Track circle */}
                    <circle
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke="var(--border-hairline)"
                        strokeWidth="7.5"
                    />

                    {/* Progress arc */}
                    <circle
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={strokeVar}
                        strokeWidth="7.5"
                        strokeLinecap="round"
                        className="transition-[stroke-dasharray] duration-700 ease-out"
                        style={{
                            strokeDasharray: `${dashLength} ${circumference}`,
                            strokeDashoffset: 0,
                        }}
                    />
                </svg>

                {/* Center readout */}
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono tabular-nums text-[24px] font-semibold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
                        {Math.round(clampedValue)}
                        {suffix && (
                            <span className="text-[13px] font-medium text-[var(--text-muted)] ml-0.5">
                                {suffix}
                            </span>
                        )}
                    </span>
                    <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)] mt-1">
                        {label}
                    </span>
                </div>
            </div>
            {sublabel && (
                <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {sublabel}
                </span>
            )}
        </div>
    );
};
