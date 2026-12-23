import React from 'react';

interface KeycapProps {
  children: React.ReactNode;
  className?: string;
  active?: boolean;
}

export const Keycap: React.FC<KeycapProps> = ({ children, className = '', active = false }) => (
  <kbd
    className={`keycap ${
      active ? '!bg-[var(--accent)] !text-[var(--accent-text)] !border-[var(--accent)]' : ''
    } ${className}`}
  >
    {children}
  </kbd>
);
