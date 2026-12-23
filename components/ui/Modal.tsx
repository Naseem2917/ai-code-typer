import React, { useEffect, useRef, useContext, createContext } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Card } from './Card';
import { Button } from './Button';
import { AppContext } from '../../context/AppContext';
import { useAccessKey } from '../../hooks/useAccessKey';

export const ModalContext = createContext(false);

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  maxWidthClass = 'max-w-lg',
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const context = useContext(AppContext);
  const modalRoot = typeof document !== 'undefined' ? document.getElementById('modal-root') : null;

  useAccessKey('X', onClose, { disabled: !isOpen });

  useEffect(() => {
    if (isOpen) {
      context?.registerModalOpen();
      return () => {
        context?.registerModalClose();
      };
    }
  }, [isOpen, context]);

  useEffect(() => {
    const root = document.getElementById('root');
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      root?.classList.add('modal-open-blur');
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }

    return () => {
      root?.classList.remove('modal-open-blur');
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen || !modalRoot) {
    return null;
  }

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 p-3 sm:p-4 animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <Card
        ref={modalRef}
        className={`w-full ${maxWidthClass} max-h-[92dvh] flex flex-col overflow-hidden rounded-panel shadow-popover animate-fade-in-up`}
      >
        <ModalContext.Provider value={true}>
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-hairline)] shrink-0">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              {title}
            </h2>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="!w-8 !h-8 -mr-1"
              aria-label="Close modal"
              title="Close (Alt+X)"
              accessKeyChar="X"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </Button>
          </div>
          <div className="px-5 py-4 overflow-y-auto flex-1 min-h-0">
            {children}
          </div>
        </ModalContext.Provider>
      </Card>
    </div>
  );

  return createPortal(modalContent, modalRoot);
};
