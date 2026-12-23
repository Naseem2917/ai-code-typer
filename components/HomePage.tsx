import React, { useContext, useEffect } from 'react';
import { ArrowRight, FileCode2, Keyboard, BarChart3, ArrowUpRight } from 'lucide-react';
import { Button } from './ui/Button';
import { Keycap } from './ui/Keycap';
import { HomePreview } from './HomePreview';
import { AppContext } from '../context/AppContext';
import { SUPPORTED_LANGUAGES } from '../constants';

interface HomePageProps {
  onStartPractice: () => void;
}

const FEATURES = [
  {
    icon: FileCode2,
    title: 'Real syntax, not prose',
    description:
      'Generate fresh snippets with Gemini or paste and upload your own multi-file project queue with indentation preserved.',
  },
  {
    icon: Keyboard,
    title: 'Keystroke diagnostics',
    description:
      'Track per-key error rates, configure consecutive-error blocking, and drill weak symbols with targeted practice sessions.',
  },
  {
    icon: BarChart3,
    title: 'Local-first analytics',
    description:
      'Review WPM trends, accuracy goals, and session history offline in your browser, or sign in to sync via Firestore.',
  },
];

const HomePage: React.FC<HomePageProps> = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('AppContext not found');

  const {
    isSetupModalOpen,
    openSetupModal,
    navigateTo,
    setSelectedLanguage,
    selectedLanguage,
  } = context;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        isSetupModalOpen ||
        (e.target as HTMLElement).closest('input, textarea, select, button, a')
      ) {
        return;
      }
      if (e.key === 'Enter' || (e.key === 'Enter' && e.ctrlKey)) {
        e.preventDefault();
        openSetupModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSetupModalOpen, openSetupModal]);

  const handleLaunchLanguage = (languageId: string) => {
    const lang = SUPPORTED_LANGUAGES.find((l) => l.id === languageId);
    if (lang) setSelectedLanguage(lang);
    openSetupModal();
  };

  return (
    <div className="w-full">
      {/* Asymmetric Split Hero */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-10 pb-14 sm:pt-14 sm:pb-20 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Copy Column */}
          <div className="lg:col-span-5 space-y-6 animate-fade-in-up">
            <h1 className="text-[36px] sm:text-[44px] lg:text-[52px] font-semibold leading-[1.08] tracking-[-0.025em] text-[var(--text-primary)]">
              Build muscle memory for real code
            </h1>

            <p className="text-[15.5px] sm:text-[17px] leading-[1.6] text-[var(--text-secondary)] max-w-[46ch]">
              A focused typing studio for developers. Practice authentic syntax across 16 languages with live WPM feedback, error blocking, and per-key diagnostics.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={openSetupModal} className="group">
                Start practicing
                <ArrowRight
                  className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  strokeWidth={2}
                />
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => navigateTo('dashboard')}
              >
                View dashboard
              </Button>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-[var(--text-muted)]">
              <span>16 languages</span>
              <span className="hidden sm:inline text-[var(--border-strong)]" aria-hidden="true">/</span>
              <span>4 practice modes</span>
              <span className="hidden sm:inline text-[var(--border-strong)]" aria-hidden="true">/</span>
              <span className="hidden sm:inline-flex items-center gap-1.5">
                Quick start <Keycap>Enter</Keycap>
              </span>
              <span className="sm:hidden">AI or custom snippets</span>
            </div>
          </div>

          {/* Right Interactive Preview Column */}
          <div className="lg:col-span-7 min-w-0 animate-fade-in-up">
            <HomePreview onLaunchLanguage={handleLaunchLanguage} />
          </div>
        </div>
      </section>

      {/* Hairline Feature Grid */}
      <section className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-14 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="flex flex-col gap-3">
                  <div className="w-9 h-9 rounded-control bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)]">
                    <Icon className="w-[18px] h-[18px]" strokeWidth={1.65} />
                  </div>
                  <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                    {feature.title}
                  </h2>
                  <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Supported Languages Picker */}
      <section className="border-t border-[var(--border-hairline)]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-14 sm:py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
            <div>
              <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Supported languages
              </h2>
              <p className="text-[14px] text-[var(--text-secondary)] mt-1">
                Select any language to open practice setup with syntax highlighting configured.
              </p>
            </div>
            <span className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
              {SUPPORTED_LANGUAGES.length} languages
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const isSelected = selectedLanguage.id === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => handleLaunchLanguage(lang.id)}
                  className={`h-11 px-3 rounded-control font-mono text-[12.5px] font-medium border text-left flex items-center justify-between btn-press ${
                    isSelected
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="truncate">{lang.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[13px] text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="font-semibold text-[var(--text-primary)]">AI Code Typer</span>
            <button
              type="button"
              onClick={openSetupModal}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              Practice
            </button>
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigateTo('history')}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              History
            </button>
          </div>
          <a
            href="https://github.com/Naseem2917/ai-code-typer"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] transition-colors"
          >
            <span>GitHub</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </a>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
