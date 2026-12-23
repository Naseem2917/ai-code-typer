import React, { useContext, useState } from 'react';
import {
  Code2,
  Sun,
  Moon,
  Keyboard,
  Settings as SettingsIcon,
  Minus,
  Plus,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppContext } from '../context/AppContext';
import { Button } from './ui/Button';
import { FontSize } from '../types';
import { useAccessKey } from '../hooks/useAccessKey';
import { Modal } from './ui/Modal';
import { Settings } from './Settings';

const FONT_SIZES: FontSize[] = ['sm', 'md', 'lg', 'xl'];

const Header: React.FC = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('AppContext not found');
  const {
    theme,
    toggleTheme,
    fontSize,
    increaseFontSize,
    decreaseFontSize,
    showKeyboard,
    toggleKeyboard,
    page,
    navigateTo,
    requestFocusOnCode,
    isSetupModalOpen,
  } = context;

  const { user, loginWithGoogle, loading } = useAuth();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useAccessKey('U', () => navigateTo('profile'), { disabled: isSetupModalOpen || !user });

  const handleSettingChange = (action: () => void) => {
    action();
    if (page === 'practice') {
      requestFocusOnCode();
    }
  };

  const currentSizeIndex = FONT_SIZES.indexOf(fontSize);
  const canDecrease = currentSizeIndex > 0;
  const canIncrease = currentSizeIndex < FONT_SIZES.length - 1;

  const navItems: {
    id: 'home' | 'practice' | 'dashboard';
    label: string;
    accessKeyChar: string;
    onClick: () => void;
  }[] = [
    {
      id: 'home',
      label: 'Home',
      accessKeyChar: 'H',
      onClick: () => navigateTo('home'),
    },
    {
      id: 'practice',
      label: 'Practice',
      accessKeyChar: 'P',
      onClick: () => {
        if (!context.snippet) {
          context.openSetupModal();
        } else {
          navigateTo('practice');
        }
      },
    },
    {
      id: 'dashboard',
      label: 'Dashboard',
      accessKeyChar: 'D',
      onClick: () => navigateTo('dashboard'),
    },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-40 h-14 bg-[var(--bg-header)] backdrop-blur-sm border-b border-[var(--border-hairline)]">
      <div className="max-w-[1360px] mx-auto h-full px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2">
        {/* Left: Brand + Desktop Navigation */}
        <div className="flex items-center gap-4 lg:gap-7 min-w-0">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2 text-[var(--text-primary)] hover:opacity-80 btn-press whitespace-nowrap shrink-0 rounded-control px-1 py-1"
            aria-label="AI Code Typer home"
          >
            <span className="w-7 h-7 rounded-[7px] bg-[var(--bg-subtle)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
              <Code2 className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.75} />
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              AI Code Typer
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
            {navItems.map((item) => {
              const isActive = page === item.id;
              return (
                <Button
                  key={item.id}
                  onClick={item.onClick}
                  variant="ghost"
                  size="sm"
                  accessKeyChar={item.accessKeyChar}
                  disabled={isSetupModalOpen}
                  aria-current={isActive ? 'page' : undefined}
                  className={`!px-3 !h-8 !text-[13.5px] font-medium ${
                    isActive
                      ? '!bg-[var(--bg-subtle)] !text-[var(--text-primary)] border border-[var(--border-hairline)]'
                      : 'text-[var(--text-secondary)] border border-transparent hover:!text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </Button>
              );
            })}
          </nav>
        </div>

        {/* Right: Controls & Account */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {page === 'practice' && (
            <div className="hidden sm:flex items-center gap-0.5 mr-1 pr-2 border-r border-[var(--border-hairline)]">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleSettingChange(decreaseFontSize)}
                disabled={!canDecrease || isSetupModalOpen}
                aria-label="Decrease code font size"
                title="Decrease font size (Alt+-)"
                accessKeyChar="-"
                className="!w-8 !h-8"
              >
                <Minus className="w-4 h-4" strokeWidth={1.75} />
              </Button>
              <span className="font-mono text-[11px] uppercase text-[var(--text-muted)] w-5 text-center select-none">
                {fontSize}
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleSettingChange(increaseFontSize)}
                disabled={!canIncrease || isSetupModalOpen}
                aria-label="Increase code font size"
                title="Increase font size (Alt+=)"
                accessKeyChar="="
                className="!w-8 !h-8"
              >
                <Plus className="w-4 h-4" strokeWidth={1.75} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleSettingChange(toggleKeyboard)}
                aria-label={showKeyboard ? 'Hide on-screen keyboard' : 'Show on-screen keyboard'}
                aria-pressed={showKeyboard}
                title="Toggle keyboard (Alt+K)"
                disabled={isSetupModalOpen}
                accessKeyChar="K"
                className={`!w-8 !h-8 ${
                  showKeyboard ? '!bg-[var(--bg-subtle)] !text-[var(--accent)]' : ''
                }`}
              >
                <Keyboard className="w-4 h-4" strokeWidth={1.75} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsSettingsOpen(true)}
                aria-label="Open sound settings"
                title="Settings (Alt+S)"
                disabled={isSetupModalOpen}
                accessKeyChar="S"
                className="!w-8 !h-8"
              >
                <SettingsIcon className="w-4 h-4" strokeWidth={1.75} />
              </Button>
            </div>
          )}

          {/* Theme Toggle */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => handleSettingChange(toggleTheme)}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title={theme === 'light' ? 'Dark mode (Alt+M)' : 'Light mode (Alt+M)'}
            accessKeyChar="M"
            disabled={isSetupModalOpen}
            className="!w-9 !h-9 md:!w-8 md:!h-8"
          >
            {theme === 'light' ? (
              <Moon className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <Sun className="w-4 h-4" strokeWidth={1.75} />
            )}
          </Button>

          {/* Mobile Practice Settings button */}
          {page === 'practice' && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Open sound settings"
              disabled={isSetupModalOpen}
              className="sm:hidden !w-9 !h-9"
            >
              <SettingsIcon className="w-4 h-4" strokeWidth={1.75} />
            </Button>
          )}

          {/* Account */}
          {loading ? (
            <div className="w-8 h-8 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)]" />
          ) : user ? (
            <button
              type="button"
              onClick={() => navigateTo('profile')}
              className={`w-8 h-8 rounded-full overflow-hidden border btn-press shrink-0 ${
                page === 'profile'
                  ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
                  : 'border-[var(--border-strong)] hover:border-[var(--text-secondary)]'
              }`}
              aria-label="Open user profile"
            >
              <img
                src={
                  user.photoURL ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || 'U')}&background=18181b&color=ffffff`
                }
                alt={user.displayName || 'User profile'}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.dataset.fallback) {
                    img.dataset.fallback = '1';
                    img.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || 'U')}&background=18181b&color=ffffff`;
                  }
                }}
                className="w-full h-full object-cover"
              />
            </button>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={loginWithGoogle}
                className="hidden sm:inline-flex !h-8 !px-3"
              >
                Sign in
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={loginWithGoogle}
                aria-label="Sign in with Google"
                title="Sign in"
                className="sm:hidden !w-9 !h-9"
              >
                <LogIn className="w-4 h-4" strokeWidth={1.75} />
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Settings Modal */}
      <Modal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        title="Settings"
      >
        <Settings />
      </Modal>
    </header>
  );
};

export default Header;
