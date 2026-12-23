import React, { useEffect, useRef } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  message: React.ReactNode;
  buttons: {
    label: string;
    onClick: () => void;
    variant?: 'primary' | 'secondary' | 'ghost' | 'outline' | 'destructive';
    className?: string;
  }[];
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  onClose,
  title,
  message,
  buttons,
}) => {
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    buttonRefs.current = buttonRefs.current.slice(0, buttons.length);
  }, [buttons]);

  useEffect(() => {
    if (!isOpen) return;
    const focusTimeout = setTimeout(() => buttonRefs.current[0]?.focus(), 80);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') return;
      const focusable = buttonRefs.current.filter(Boolean) as HTMLElement[];
      if (focusable.length === 0) return;
      const currentIndex = focusable.findIndex((btn) => btn === document.activeElement);

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        focusable[(currentIndex + 1) % focusable.length]?.focus();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        focusable[(currentIndex - 1 + focusable.length) % focusable.length]?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimeout);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, buttons]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="text-[14px] leading-relaxed text-[var(--text-secondary)] mb-6">
        {message}
      </div>
      <div className="flex justify-center items-center gap-2.5 pt-4 border-t border-[var(--border-hairline)]">
        {buttons.map((btn, index) => (
          <Button
            key={btn.label}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            onClick={btn.onClick}
            variant={btn.variant || (index === buttons.length - 1 ? 'primary' : 'outline')}
            className={btn.className || ''}
          >
            {btn.label}
          </Button>
        ))}
      </div>
    </Modal>
  );
};
