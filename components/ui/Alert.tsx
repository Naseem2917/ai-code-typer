import React, { useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Info, XCircle } from 'lucide-react';
import { AppContext } from '../../context/AppContext';

export const Alert: React.FC = () => {
  const context = useContext(AppContext);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!context || !mounted || !context.alertMessage) return null;
  const { alertMessage } = context;
  const alertRoot = document.getElementById('alert-root');
  if (!alertRoot) return null;

  const iconMap = {
    warning: <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0" strokeWidth={1.75} />,
    info: <Info className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.75} />,
    error: <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0" strokeWidth={1.75} />,
  };

  const borderMap = {
    warning: 'border-[var(--warning)]',
    info: 'border-[var(--accent)]',
    error: 'border-[var(--danger)]',
  };

  return createPortal(
    <div
      className="fixed top-16 inset-x-3 sm:inset-x-0 z-[10000] flex justify-center pointer-events-none"
      role="status"
      aria-live="polite"
    >
      <div
        className={`pointer-events-auto max-w-md px-4 py-2.5 rounded-control bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] border-l-[3px] ${borderMap[alertMessage.type]} shadow-popover flex items-center gap-2.5 text-[13.5px] font-medium animate-fade-in-up`}
      >
        {iconMap[alertMessage.type]}
        <span>{alertMessage.message}</span>
      </div>
    </div>,
    alertRoot
  );
};
