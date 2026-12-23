import React, { useEffect, useState, useRef, useMemo, useContext } from 'react';
import {
  RotateCcw,
  Plus,
  BarChart3,
  ArrowRight,
  Play,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { StarRating } from './StarRating';
import { CircularGauge } from './CircularGauge';
import { ConfettiEffect } from './ConfettiEffect';
import { calculateStars, getStarMessage } from '../utils/starCalculation';
import { AppContext } from '../context/AppContext';
import { soundManager } from '../utils/soundManager';

interface ResultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPracticeSame: () => void;
  onNewSnippet: () => void;
  onViewProgress: () => void;
  isCustomSession: boolean;
  lastPracticeAction: 'generate' | 'upload' | 'practice_same' | null;
  stats: {
    wpm: number;
    accuracy: number;
    errors: number;
    duration: number;
  };
  title?: string;
  isEarlyExit?: boolean;
  isMultiFileSession?: boolean;
  onNextSnippet?: () => void;
  hasNextSnippet?: boolean;
  sessionErrorMap?: Record<string, number>;
  sessionAttemptMap?: Record<string, number>;
  saveStatus?: { saved: boolean; reason?: string } | null;
}

interface ActionItem {
  label: string;
  action: () => void;
  icon: React.ReactNode;
}

const formatDuration = (totalSeconds: number): string => {
  if (isNaN(totalSeconds) || totalSeconds < 0) {
    return '0:00';
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

export const ResultsModal: React.FC<ResultsModalProps> = ({
  isOpen,
  onClose,
  onPracticeSame,
  onNewSnippet,
  onViewProgress,
  lastPracticeAction,
  stats,
  title,
  isEarlyExit = false,
  isMultiFileSession = false,
  onNextSnippet,
  hasNextSnippet = false,
  saveStatus,
}) => {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const context = useContext(AppContext);
  const { wpmGoal = 20, accuracyGoal = 95 } = context || {};

  const stars = calculateStars(stats.wpm, stats.accuracy, wpmGoal, accuracyGoal);
  const starMessage = getStarMessage(stars);

  // Animate values in immediately on open without changing layout height
  const [gaugesReady, setGaugesReady] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setGaugesReady(false);
      return;
    }

    const frame = requestAnimationFrame(() => {
      setGaugesReady(true);
    });

    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  // Sequential star unlock sounds
  useEffect(() => {
    if (!isOpen) return;

    const totalStars = Math.floor(stars);
    const soundTimeouts: number[] = [];

    for (let i = 1; i <= totalStars; i++) {
      const timeout = window.setTimeout(() => {
        soundManager.playStar(i);
      }, 120 + (i - 1) * 140);
      soundTimeouts.push(timeout);
    }

    return () => soundTimeouts.forEach(clearTimeout);
  }, [isOpen, stars]);

  const buttons = useMemo<ActionItem[]>(() => {
    const newSnippetButton: ActionItem = {
      label: 'New Snippet',
      action: onNewSnippet,
      icon: <Plus className="w-4 h-4" strokeWidth={1.75} />,
    };
    const practiceSameButton: ActionItem = {
      label: 'Practice Same Code',
      action: onPracticeSame,
      icon: <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />,
    };
    const viewProgressButton: ActionItem = {
      label: 'View Progress',
      action: onViewProgress,
      icon: <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.75} />,
    };
    const nextSnippetButton: ActionItem = {
      label: 'Next Snippet',
      action: onNextSnippet!,
      icon: <ArrowRight className="w-4 h-4" strokeWidth={1.75} />,
    };
    const resumeButton: ActionItem = {
      label: 'Resume',
      action: onClose,
      icon: <Play className="w-4 h-4" strokeWidth={1.75} />,
    };

    const actionButtons: ActionItem[] = [];

    if (hasNextSnippet && onNextSnippet) {
      actionButtons.push(nextSnippetButton);
    }

    if (isEarlyExit) {
      actionButtons.push(resumeButton, newSnippetButton, practiceSameButton, viewProgressButton);
    } else {
      if (lastPracticeAction === 'practice_same' && !isMultiFileSession) {
        actionButtons.push(practiceSameButton, newSnippetButton);
      } else {
        actionButtons.push(newSnippetButton, practiceSameButton);
      }
      actionButtons.push(viewProgressButton);
    }

    return actionButtons;
  }, [
    isEarlyExit,
    isMultiFileSession,
    lastPracticeAction,
    onNewSnippet,
    onPracticeSame,
    onViewProgress,
    onNextSnippet,
    hasNextSnippet,
    onClose,
  ]);

  useEffect(() => {
    buttonRefs.current = buttonRefs.current.slice(0, buttons.length);
  }, [buttons]);

  useEffect(() => {
    if (isOpen) {
      setFocusedIndex(0);
      const t = window.setTimeout(() => {
        buttonRefs.current[0]?.focus();
      }, 60);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isOpen) return;
      if (event.key === 'Tab') return;

      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
        event.preventDefault();
        const newIndex = (focusedIndex + 1) % buttons.length;
        setFocusedIndex(newIndex);
        buttonRefs.current[newIndex]?.focus();
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        event.preventDefault();
        const newIndex = (focusedIndex - 1 + buttons.length) % buttons.length;
        setFocusedIndex(newIndex);
        buttonRefs.current[newIndex]?.focus();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        buttonRefs.current[focusedIndex]?.click();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, buttons, focusedIndex]);

  const accuracyColor =
    stats.accuracy >= accuracyGoal
      ? 'success'
      : stats.accuracy >= accuracyGoal - 10
        ? 'warning'
        : 'danger';

  const primaryBtn = buttons[0];
  const secondaryBtns = buttons.slice(1);
  const showSaveNotice = isEarlyExit || (saveStatus && !saveStatus.saved);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title || 'Session complete'} maxWidthClass="max-w-[440px]">
      <div className="space-y-4">
        {/* Rating & Summary */}
        <div className="flex flex-col items-center gap-2 text-center pt-0.5">
          <StarRating stars={stars} animated={isOpen} size={28} />
          <p className="text-[14px] font-medium text-[var(--text-secondary)]">
            {starMessage}
          </p>
        </div>

        {/* Unified KPI Card */}
        <div className="rounded-card border border-[var(--border-hairline)] bg-[var(--bg-subtle)] overflow-hidden">
          <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] py-4 px-2">
            <div className="flex justify-center">
              <CircularGauge
                value={gaugesReady ? stats.accuracy : 0}
                max={100}
                label="Accuracy"
                suffix="%"
                sublabel={`Goal ${accuracyGoal}%`}
                color={accuracyColor}
                size={104}
              />
            </div>
            <div className="flex justify-center">
              <CircularGauge
                value={gaugesReady ? stats.wpm : 0}
                max={Math.max(wpmGoal, stats.wpm, 1)}
                label="WPM"
                sublabel={`Goal ${wpmGoal}`}
                color="accent"
                size={104}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-[12px] font-medium text-[var(--text-muted)]">
                Errors
              </span>
              <span
                className={`font-mono tabular-nums text-[15px] font-semibold ${
                  stats.errors > 0 ? 'text-[var(--danger)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {stats.errors}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-[12px] font-medium text-[var(--text-muted)]">
                Duration
              </span>
              <span className="font-mono tabular-nums text-[15px] font-semibold text-[var(--text-primary)]">
                {formatDuration(stats.duration)}
              </span>
            </div>
          </div>
        </div>

        {/* Save Status Notice */}
        {showSaveNotice && (
          <div
            className={`flex items-start gap-2 rounded-control border px-3 py-2 text-[12px] leading-snug ${
              saveStatus?.saved
                ? 'border-[var(--success)] bg-[var(--success-soft)] text-[var(--success)]'
                : 'border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]'
            }`}
          >
            {saveStatus?.saved ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.9} />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.9} />
            )}
            <span className="font-medium">
              {saveStatus?.saved
                ? 'Progress saved.'
                : saveStatus?.reason || 'Session ended early — not saved.'}
            </span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-0.5">
          {primaryBtn && (
            <Button
              key={primaryBtn.label}
              ref={(el) => {
                buttonRefs.current[0] = el;
              }}
              size="lg"
              className="w-full"
              onClick={primaryBtn.action}
              variant={focusedIndex === 0 ? 'primary' : 'secondary'}
              onMouseEnter={() => setFocusedIndex(0)}
              onFocus={() => setFocusedIndex(0)}
            >
              {primaryBtn.icon}
              <span>{primaryBtn.label}</span>
            </Button>
          )}

          {secondaryBtns.length > 0 && (
            <div
              className={`grid gap-2.5 ${
                secondaryBtns.length >= 2 ? 'grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {secondaryBtns.map((btn, i) => {
                const index = i + 1;
                const isOrphanLast =
                  secondaryBtns.length > 1 &&
                  secondaryBtns.length % 2 === 1 &&
                  i === secondaryBtns.length - 1;
                return (
                  <Button
                    key={btn.label}
                    ref={(el) => {
                      buttonRefs.current[index] = el;
                    }}
                    size="md"
                    className={`w-full whitespace-nowrap ${isOrphanLast ? 'col-span-2' : ''}`}
                    onClick={btn.action}
                    variant={focusedIndex === index ? 'primary' : 'secondary'}
                    onMouseEnter={() => setFocusedIndex(index)}
                    onFocus={() => setFocusedIndex(index)}
                  >
                    {btn.icon}
                    <span className="truncate">{btn.label}</span>
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Confetti for high scores */}
      {isOpen && stars >= 4 && <ConfettiEffect />}
    </Modal>
  );
};
