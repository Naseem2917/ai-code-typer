import React, { useEffect, useRef } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from './ui/Button';

interface FrustrationModalProps {
  isOpen: boolean;
  onRestart: () => void;
}

export const FrustrationModal: React.FC<FrustrationModalProps> = ({ isOpen, onRestart }) => {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => buttonRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 animate-fade-in"
      onClick={(e) => e.stopPropagation()}
      role="alertdialog"
      aria-modal="true"
      aria-label="Multiple consecutive errors detected"
    >
      <div className="surface-card rounded-panel shadow-popover p-6 sm:p-7 max-w-sm w-full text-center animate-fade-in-up">
        <div className="w-11 h-11 mx-auto mb-4 rounded-control bg-[var(--danger-soft)] border border-[var(--danger)]/30 flex items-center justify-center text-[var(--danger)]">
          <AlertTriangle className="w-5 h-5" strokeWidth={1.75} />
        </div>
        <h2 className="text-[18px] font-semibold text-[var(--text-primary)] mb-2">
          Slow down for accuracy
        </h2>
        <p className="text-[13.5px] text-[var(--text-secondary)] mb-6 leading-relaxed">
          Ten consecutive errors detected. Take a breath, focus on exact keystrokes, and restart the snippet.
        </p>
        <Button
          ref={buttonRef}
          onClick={onRestart}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.stopPropagation();
              e.preventDefault();
              onRestart();
            }
          }}
          variant="primary"
          size="md"
          className="w-full"
        >
          <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
          Restart snippet
        </Button>
      </div>
    </div>
  );
};
