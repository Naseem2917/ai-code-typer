import React, { useContext } from 'react';
import { Home, Terminal, BarChart3 } from 'lucide-react';
import { Page } from '../../types';
import { AppContext } from '../../context/AppContext';

interface BottomNavProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentPage, onNavigate }) => {
  const context = useContext(AppContext);
  if (!context) throw new Error('AppContext not found');

  const handleNavigate = (page: Page) => {
    if (page === 'practice' && !context.snippet) {
      context.openSetupModal();
      return;
    }
    onNavigate(page);
  };

  const navItems: { page: Page; label: string; icon: React.ReactNode }[] = [
    { page: 'home', label: 'Home', icon: <Home className="w-[18px] h-[18px]" strokeWidth={1.75} /> },
    { page: 'practice', label: 'Practice', icon: <Terminal className="w-[18px] h-[18px]" strokeWidth={1.75} /> },
    { page: 'dashboard', label: 'Dashboard', icon: <BarChart3 className="w-[18px] h-[18px]" strokeWidth={1.75} /> },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-header)] backdrop-blur-sm border-t border-[var(--border-hairline)] safe-area-bottom"
    >
      <div className="flex items-stretch justify-around h-[60px] px-2">
        {navItems.map((item) => {
          const isActive = currentPage === item.page;
          return (
            <button
              key={item.page}
              type="button"
              onClick={() => handleNavigate(item.page)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center flex-1 min-h-[44px] gap-1 rounded-control btn-press ${
                isActive
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.icon}
              <span className={`text-[11px] leading-none ${isActive ? 'font-semibold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
