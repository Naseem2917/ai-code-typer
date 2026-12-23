import React, { useState, useRef, useEffect, forwardRef, useImperativeHandle, useCallback, ReactElement, useMemo } from 'react';
import { Check } from 'lucide-react';

export interface DropdownRef {
  close: () => void;
}

interface DropdownProps {
  trigger: ReactElement;
  children: React.ReactNode;
}

interface DropdownItemProps {
  onClick: () => void;
  children: React.ReactNode;
  isActive?: boolean;
  isHighlighted?: boolean;
  onMouseEnter?: () => void;
}

export const Dropdown = forwardRef<DropdownRef, DropdownProps>(({ trigger, children }, ref) => {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const menuItems = useMemo(
    () =>
      React.Children.toArray(children).filter(
        (child) => React.isValidElement(child) && child.type === DropdownItem
      ) as React.ReactElement<DropdownItemProps>[],
    [children]
  );

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    triggerRef.current?.focus();
  }, []);

  useImperativeHandle(ref, () => ({ close: closeDropdown }));

  useEffect(() => {
    if (!isOpen) return;
    const activeChildIndex = menuItems.findIndex((child) => child.props.isActive);
    setHighlightedIndex(activeChildIndex > -1 ? activeChildIndex : 0);
    menuRef.current?.focus();

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closeDropdown();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, menuItems, closeDropdown]);

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    if (menuItems.length === 0) return;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % menuItems.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + menuItems.length) % menuItems.length);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (highlightedIndex >= 0) {
          menuItems[highlightedIndex]?.props.onClick();
          setIsOpen(false);
        }
        break;
      case 'Escape':
      case 'Tab':
        e.preventDefault();
        closeDropdown();
        break;
    }
  };

  let itemCounter = -1;
  const childrenWithProps = React.Children.map(children, (child) => {
    if (React.isValidElement(child) && child.type === DropdownItem) {
      itemCounter++;
      const currentIndex = itemCounter;
      const originalOnClick = (child.props as any).onClick;
      return React.cloneElement(child as React.ReactElement<any>, {
        isHighlighted: currentIndex === highlightedIndex,
        onMouseEnter: () => setHighlightedIndex(currentIndex),
        onClick: () => {
          if (originalOnClick) originalOnClick();
          setIsOpen(false);
        },
      });
    }
    return child;
  });

  const clonedTrigger = React.cloneElement(trigger as any, {
    ref: triggerRef,
    onClick: (e: React.MouseEvent) => {
      setIsOpen((prev) => !prev);
      if ((trigger.props as any).onClick) {
        (trigger.props as any).onClick(e);
      }
    },
    'aria-haspopup': 'true',
    'aria-expanded': isOpen,
  });

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      {clonedTrigger}
      {isOpen && (
        <div className="origin-top-right absolute right-0 mt-1.5 w-48 rounded-control bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-popover z-30 animate-fade-in-up overflow-hidden">
          <div
            ref={menuRef}
            onKeyDown={handleMenuKeyDown}
            tabIndex={-1}
            className="py-1 focus:outline-none"
            role="menu"
            aria-orientation="vertical"
          >
            {childrenWithProps}
          </div>
        </div>
      )}
    </div>
  );
});

Dropdown.displayName = 'Dropdown';

export const DropdownItem: React.FC<DropdownItemProps> = ({
  onClick,
  children,
  isActive = false,
  isHighlighted = false,
  onMouseEnter,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      className={`w-full flex items-center justify-between px-3 py-2 text-[13px] text-left btn-press ${
        isHighlighted
          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
      }`}
      role="menuitem"
      tabIndex={-1}
    >
      <span className={isActive ? 'font-semibold text-[var(--text-primary)]' : 'font-normal'}>
        {children}
      </span>
      {isActive && <Check className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={2} />}
    </button>
  );
};
