import React, { forwardRef, useContext } from 'react';
import { AppContext } from '../../context/AppContext';
import { AccessKeyLabel } from './AccessKeyLabel';
import { ModalContext } from './Modal';

interface SegmentedControlProps {
  options: { label: string; value: string }[];
  selectedValue: string;
  onSelect: (value: any) => void;
  disabled?: boolean;
  accessKeyChars?: (string | undefined)[];
  fullWidth?: boolean;
  className?: string;
}

export const SegmentedControl = forwardRef<HTMLDivElement, SegmentedControlProps>(
  (
    {
      options,
      selectedValue,
      onSelect,
      disabled = false,
      accessKeyChars,
      fullWidth = true,
      className = '',
    },
    ref
  ) => {
    const context = useContext(AppContext);
    const isInsideModal = useContext(ModalContext);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      const currentIndex = options.findIndex((opt) => opt.value === selectedValue);

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nextIndex = (currentIndex + 1) % options.length;
        onSelect(options[nextIndex].value);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prevIndex = (currentIndex - 1 + options.length) % options.length;
        onSelect(options[prevIndex].value);
      }
    };

    const shouldShowLabels =
      context?.isAccessKeyMenuVisible && (isInsideModal || !context?.isAnyModalOpen);

    return (
      <div
        ref={ref}
        role="tablist"
        tabIndex={disabled ? -1 : 0}
        onKeyDown={handleKeyDown}
        className={`inline-flex items-center gap-1 p-1 rounded-control bg-[var(--bg-subtle)] border border-[var(--border-hairline)] ${
          fullWidth ? 'w-full' : ''
        } ${disabled ? 'opacity-50 pointer-events-none' : ''} ${className}`}
      >
        {options.map(({ label, value }, index) => {
          const isSelected = selectedValue === value;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelect(value)}
              disabled={disabled}
              tabIndex={-1}
              className={`relative flex-1 min-w-0 h-8 px-2.5 sm:px-3 rounded-[6px] text-[13px] font-medium whitespace-nowrap btn-press cursor-pointer ${
                isSelected
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-card font-semibold'
                  : 'bg-transparent text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]'
              }`}
            >
              {shouldShowLabels && accessKeyChars?.[index] && (
                <AccessKeyLabel label={accessKeyChars[index]!} />
              )}
              <span className="truncate block">{label}</span>
            </button>
          );
        })}
      </div>
    );
  }
);

SegmentedControl.displayName = 'SegmentedControl';
