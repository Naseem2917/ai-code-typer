import React from 'react';
import ReactDOM from 'react-dom';
import { X } from 'lucide-react';
import { Keycap } from './Keycap';

interface MobileActionMenuItem {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  shortcut?: string;
}

interface MobileActionMenuProps {
  isOpen: boolean;
  onClose: () => void;
  items: MobileActionMenuItem[];
  title?: string;
}

export const MobileActionMenu: React.FC<MobileActionMenuProps> = ({
  isOpen,
  onClose,
  items,
  title = 'Actions',
}) => {
  if (!isOpen) return null;
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return null;

  return ReactDOM.createPortal(
    <>
      <div
        className="fixed inset-0 bg-black/50 z-50 animate-fade-in"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed bottom-0 left-0 right-0 z-50 animate-slide-up safe-area-bottom"
      >
        <div className="surface-card rounded-t-panel rounded-b-none border-b-0 shadow-popover mx-0 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-hairline)]">
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close actions menu"
              className="w-8 h-8 flex items-center justify-center rounded-control text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] btn-press"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
          <div className="p-2 max-h-[60dvh] overflow-y-auto space-y-0.5">
            {items.map((item, index) => (
              <button
                key={index}
                type="button"
                onClick={() => {
                  item.onClick();
                  onClose();
                }}
                disabled={item.disabled}
                className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-control text-left btn-press hover:bg-[var(--bg-subtle)] disabled:opacity-45 disabled:pointer-events-none"
              >
                <span className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-[7px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
                  {item.icon}
                </span>
                <span className="flex-1 text-[14px] font-medium text-[var(--text-primary)]">
                  {item.label}
                </span>
                {item.shortcut && <Keycap>{item.shortcut}</Keycap>}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>,
    modalRoot
  );
};

export default MobileActionMenu;
