import React, { useState, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import { ChevronDown, Check } from 'lucide-react';

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'disabled'> {
  options: SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
}

export interface SelectRef {
  focus: () => void;
  toggle: () => void;
  getTriggerElement: () => HTMLButtonElement | null;
}

export const Select = forwardRef<SelectRef, SelectProps>(
  ({ options, className = '', value, onChange, disabled = false }, ref) => {
    const [isOpen, setIsOpen] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState(
      Math.max(0, options.findIndex((o) => o.value === value))
    );
    const [openUpwards, setOpenUpwards] = useState(false);

    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const selectedOption = options.find((o) => o.value === value);

    useEffect(() => {
      setHighlightedIndex(Math.max(0, options.findIndex((o) => o.value === value)));
    }, [value, options]);

    useEffect(() => {
      if (!isOpen) return;
      const handleKeyDown = (e: KeyboardEvent) => {
        switch (e.key) {
          case 'Escape':
            setIsOpen(false);
            triggerRef.current?.focus();
            break;
          case 'ArrowUp':
            e.preventDefault();
            setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
            break;
          case 'ArrowDown':
            e.preventDefault();
            setHighlightedIndex((prev) => (prev + 1) % options.length);
            break;
          case 'Enter':
          case ' ':
            e.preventDefault();
            if (highlightedIndex >= 0 && highlightedIndex < options.length) {
              onChange(options[highlightedIndex].value);
            }
            setIsOpen(false);
            triggerRef.current?.focus();
            break;
        }
      };

      const handleClickOutside = (e: MouseEvent) => {
        if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
          setIsOpen(false);
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('keydown', handleKeyDown);
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }, [isOpen, highlightedIndex, options, onChange]);

    useImperativeHandle(ref, () => ({
      focus: () => triggerRef.current?.focus(),
      toggle: () => {
        if (disabled) return;
        setIsOpen((prev) => !prev);
      },
      getTriggerElement: () => triggerRef.current,
    }));

    useEffect(() => {
      if (isOpen) {
        const listElement = containerRef.current?.querySelector('ul');
        const highlightedElement = listElement?.children[highlightedIndex] as HTMLElement;
        highlightedElement?.scrollIntoView({ block: 'nearest' });
      }
    }, [highlightedIndex, isOpen]);

    useEffect(() => {
      if (isOpen && triggerRef.current) {
        const rect = triggerRef.current.getBoundingClientRect();
        setOpenUpwards(window.innerHeight - rect.bottom < 220);
      }
    }, [isOpen]);

    return (
      <div ref={containerRef} className={`relative ${className}`}>
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setIsOpen(!isOpen)}
          onKeyDown={(e) => {
            if (!disabled && !isOpen && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
              e.preventDefault();
              e.stopPropagation();
              const currentIndex = options.findIndex((o) => o.value === value);
              const direction = e.key === 'ArrowRight' ? 1 : -1;
              const newIndex =
                currentIndex !== -1 ? (currentIndex + direction + options.length) % options.length : 0;
              onChange(options[newIndex].value);
            }
          }}
          className="w-full h-9 flex items-center justify-between px-3 text-[13.5px] text-[var(--text-primary)] bg-[var(--bg-subtle)] border border-[var(--border-strong)] hover:border-[var(--text-muted)] rounded-control btn-press disabled:opacity-50 disabled:cursor-not-allowed"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
        >
          <span className="truncate font-medium">{selectedOption?.label || 'Select...'}</span>
          <ChevronDown
            className={`w-4 h-4 text-[var(--text-muted)] shrink-0 ml-2 transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
            strokeWidth={1.75}
          />
        </button>

        {isOpen && (
          <ul
            className={`absolute z-[120] w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-popover max-h-60 rounded-control py-1 text-[13.5px] overflow-auto ${
              openUpwards ? 'bottom-full mb-1.5' : 'mt-1.5'
            }`}
            tabIndex={-1}
            role="listbox"
          >
            {options.map((option, index) => {
              const isSelected = value === option.value;
              const isHighlighted = highlightedIndex === index;
              return (
                <li
                  key={option.value}
                  className={`cursor-pointer select-none flex items-center justify-between px-3 py-2 btn-press ${
                    isHighlighted
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                    triggerRef.current?.focus();
                  }}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  role="option"
                  aria-selected={isSelected}
                >
                  <span className={`truncate ${isSelected ? 'font-semibold text-[var(--text-primary)]' : 'font-normal'}`}>
                    {option.label}
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" strokeWidth={2} />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }
);

Select.displayName = 'Select';
