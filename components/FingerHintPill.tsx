import React from 'react';
import { KeyTarget, getFingerLabel } from '../utils/fingerMapping';
import { Keycap } from './ui/Keycap';

interface FingerHintPillProps {
  target: KeyTarget | null;
  isError?: boolean;
  isPaused?: boolean;
  isFinished?: boolean;
}

/**
 * Compact mobile-friendly finger hint derived from the EXACT same
 * resolveKeyTarget() mapping as the desktop SVG VirtualHands overlay.
 */
export const FingerHintPill: React.FC<FingerHintPillProps> = ({
  target,
  isError = false,
  isPaused = false,
  isFinished = false,
}) => {
  if (isFinished || isPaused || !target) return null;

  return (
    <div
      className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-control border text-[12px] shrink-0 ${
        isError
          ? 'bg-[var(--danger-soft)] border-[var(--danger)] text-[var(--danger)]'
          : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
      }`}
      aria-live="off"
    >
      <div className="flex items-center gap-1.5 min-w-0 truncate">
        <span className="font-medium text-[var(--text-primary)] truncate">
          {target.fingerLabel}
        </span>
        {target.needsShift && target.shiftFingerId && (
          <span className="text-[var(--text-muted)] truncate">
            + {getFingerLabel(target.shiftFingerId)} Shift
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {target.needsShift && <Keycap>Shift</Keycap>}
        <Keycap active={!isError}>{target.displayChar}</Keycap>
      </div>
    </div>
  );
};
