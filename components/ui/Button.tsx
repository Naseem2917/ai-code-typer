import React, { forwardRef, useContext, useRef, useImperativeHandle } from 'react';
import { AppContext } from '../../context/AppContext';
import { useAccessKey } from '../../hooks/useAccessKey';
import { AccessKeyLabel } from './AccessKeyLabel';
import { ModalContext } from './Modal';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'outline' | 'destructive';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  accessKeyChar?: string;
  accessKeyLabel?: string;
  accessKey?: string;
  isLoading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      className = '',
      variant = 'primary',
      size = 'md',
      accessKeyChar,
      accessKeyLabel,
      isLoading,
      accessKey,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const context = useContext(AppContext);
    const isInsideModal = useContext(ModalContext);
    const buttonRef = useRef<HTMLButtonElement>(null);

    useImperativeHandle(ref, () => buttonRef.current!);

    const effectiveAccessKey = accessKeyChar || accessKey;
    useAccessKey(effectiveAccessKey, () => buttonRef.current?.click(), {
      disabled: props.disabled || isLoading,
    });

    const baseClasses =
      'btn-press relative inline-flex items-center justify-center gap-1.5 font-medium rounded-control whitespace-nowrap select-none disabled:opacity-45 disabled:pointer-events-none cursor-pointer';

    const variantClasses = {
      primary:
        'bg-[var(--accent)] text-[var(--accent-text)] hover:bg-[var(--accent-hover)] border border-transparent font-semibold',
      secondary:
        'bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-strong)]',
      ghost:
        'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] border border-transparent',
      outline:
        'bg-transparent text-[var(--text-primary)] border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]',
      destructive:
        'bg-[var(--danger)] text-white hover:opacity-90 border border-transparent',
    };

    const sizeClasses = {
      sm: 'text-[13px] h-8 px-3',
      md: 'text-[14px] h-9 px-4',
      lg: 'text-[15px] h-11 px-5',
      icon: 'h-9 w-9 p-0',
    };

    const shouldShowLabel =
      context?.isAccessKeyMenuVisible &&
      effectiveAccessKey &&
      !props.disabled &&
      (isInsideModal || !context?.isAnyModalOpen);

    return (
      <button
        ref={buttonRef}
        type={type}
        className={`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        disabled={props.disabled || isLoading}
        {...props}
      >
        {shouldShowLabel && (
          <AccessKeyLabel label={accessKeyLabel || effectiveAccessKey} />
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
