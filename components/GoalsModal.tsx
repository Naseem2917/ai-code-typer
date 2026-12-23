import React, { useState, useEffect } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';

interface GoalsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (wpmGoal: number, accuracyGoal: number, timeGoal: number) => void;
  currentWpmGoal: number;
  currentAccuracyGoal: number;
  currentTimeGoal: number;
}

export const GoalsModal: React.FC<GoalsModalProps> = ({
  isOpen,
  onClose,
  onSave,
  currentWpmGoal,
  currentAccuracyGoal,
  currentTimeGoal,
}) => {
  const [wpm, setWpm] = useState(String(currentWpmGoal));
  const [accuracy, setAccuracy] = useState(String(currentAccuracyGoal));
  const [time, setTime] = useState(String(currentTimeGoal));

  useEffect(() => {
    if (isOpen) {
      setWpm(String(currentWpmGoal));
      setAccuracy(String(currentAccuracyGoal));
      setTime(String(currentTimeGoal));
    }
  }, [isOpen, currentWpmGoal, currentAccuracyGoal, currentTimeGoal]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(parseInt(wpm, 10) || 0, parseInt(accuracy, 10) || 0, parseInt(time, 10) || 0);
  };

  const inputClass =
    'w-full h-10 px-3 rounded-control bg-[var(--bg-subtle)] border border-[var(--border-hairline)] focus:border-[var(--accent)] text-[var(--text-primary)] font-mono tabular-nums text-[14px] outline-none';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit goals" maxWidthClass="max-w-md">
      <form onSubmit={handleSave} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="time-goal" className="text-[13px] font-medium text-[var(--text-secondary)]">
            Daily time target (minutes)
          </label>
          <input
            id="time-goal"
            type="number"
            min="0"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={inputClass}
            placeholder="15"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="wpm-goal" className="text-[13px] font-medium text-[var(--text-secondary)]">
            WPM target
          </label>
          <input
            id="wpm-goal"
            type="number"
            min="0"
            value={wpm}
            onChange={(e) => setWpm(e.target.value)}
            className={inputClass}
            placeholder="60"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="accuracy-goal" className="text-[13px] font-medium text-[var(--text-secondary)]">
            Accuracy target (%)
          </label>
          <input
            id="accuracy-goal"
            type="number"
            min="0"
            max="100"
            value={accuracy}
            onChange={(e) => setAccuracy(e.target.value)}
            className={inputClass}
            placeholder="96"
          />
        </div>
        <div className="flex justify-center items-center gap-2.5 pt-4 border-t border-[var(--border-hairline)]">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Save goals
          </Button>
        </div>
      </form>
    </Modal>
  );
};
