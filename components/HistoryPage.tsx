import React, { useContext, useState, useMemo } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { AppContext } from '../context/AppContext';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { ConfirmationModal } from './ui/ConfirmationModal';
import { formatShortDate } from '../utils/dateUtils';
import { exportAllData } from '../services/dataService';

const HistoryPage: React.FC = () => {
  const context = useContext(AppContext);
  if (!context) return null;
  const { practiceHistory, deletePracticeSession, clearPracticeHistory, navigateTo, showAlert } = context;

  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    type: 'single' | 'all' | 'selected';
    timestamp?: number;
  } | null>(null);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Set<number>>(new Set());

  const handleDeleteConfirm = () => {
    if (deleteConfirmation?.type === 'single' && deleteConfirmation.timestamp) {
      deletePracticeSession(deleteConfirmation.timestamp);
    } else if (deleteConfirmation?.type === 'all') {
      clearPracticeHistory();
    } else if (deleteConfirmation?.type === 'selected') {
      const timestampsToDelete = Array.from(selectedItems);
      timestampsToDelete.forEach((timestamp) => deletePracticeSession(timestamp));
      setSelectedItems(new Set());
      setIsSelectMode(false);
      showAlert(`Deleted ${timestampsToDelete.length} session(s)`, 'info');
    }
    setDeleteConfirmation(null);
  };

  const handleExportData = () => {
    try {
      exportAllData({
        practiceHistory,
        keyErrorStats: context.keyErrorStats,
        keyAttemptStats: context.keyAttemptStats,
      });
      showAlert('Data exported successfully', 'info');
    } catch {
      showAlert('Failed to export data', 'error');
    }
  };

  const formatDuration = (totalSeconds: number) => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = Math.floor(totalSeconds % 60);
    return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
  };

  const sortedHistory = useMemo(
    () => [...practiceHistory].sort((a, b) => b.timestamp - a.timestamp),
    [practiceHistory]
  );

  const toggleSelectItem = (timestamp: number) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (next.has(timestamp)) next.delete(timestamp);
      else next.add(timestamp);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedItems.size === sortedHistory.length) setSelectedItems(new Set());
    else setSelectedItems(new Set(sortedHistory.map((s) => s.timestamp)));
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigateTo('dashboard')} aria-label="Back to dashboard">
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
            Back
          </Button>
          <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Practice history
          </h1>
          <span className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
            {sortedHistory.length}
          </span>
        </div>

        {sortedHistory.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {isSelectMode ? (
              <>
                <Button variant="ghost" size="sm" onClick={() => { setIsSelectMode(false); setSelectedItems(new Set()); }}>
                  Cancel
                </Button>
                <Button variant="secondary" size="sm" onClick={toggleSelectAll}>
                  {selectedItems.size === sortedHistory.length ? 'Deselect all' : 'Select all'}
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setDeleteConfirmation({ type: 'selected' })}
                  disabled={selectedItems.size === 0}
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  Delete ({selectedItems.size})
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" size="sm" onClick={() => setIsSelectMode(true)}>
                  Select
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-[var(--danger)] border-[var(--border-hairline)] hover:border-[var(--danger)]"
                  onClick={() => setDeleteConfirmation({ type: 'all' })}
                >
                  Clear all
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      <Card className="overflow-hidden">
        {sortedHistory.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-muted)]">
                  {isSelectMode && (
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={selectedItems.size === sortedHistory.length}
                        onChange={toggleSelectAll}
                        aria-label="Select all sessions"
                        className="w-4 h-4 accent-[var(--accent)] rounded"
                      />
                    </th>
                  )}
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3 text-right">WPM</th>
                  <th className="py-3 px-3 text-right">Accuracy</th>
                  <th className="py-3 px-3 hidden md:table-cell text-right">Duration</th>
                  <th className="py-3 px-3">Language</th>
                  <th className="py-3 px-3 hidden lg:table-cell text-right">Lines</th>
                  <th className="py-3 px-3 hidden sm:table-cell text-right">Errors</th>
                  {!isSelectMode && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                {sortedHistory.map((session) => {
                  const isSelected = selectedItems.has(session.timestamp);
                  const accTone =
                    session.accuracy >= 95
                      ? 'text-[var(--success)]'
                      : session.accuracy >= 90
                      ? 'text-[var(--warning)]'
                      : 'text-[var(--danger)]';
                  return (
                    <tr
                      key={session.timestamp}
                      onClick={isSelectMode ? () => toggleSelectItem(session.timestamp) : undefined}
                      className={`hover:bg-[var(--bg-subtle)] transition-colors ${
                        isSelectMode ? 'cursor-pointer' : ''
                      } ${isSelected ? '!bg-[var(--accent-soft)]' : ''}`}
                    >
                      {isSelectMode && (
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectItem(session.timestamp)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Select session from ${formatShortDate(session.timestamp)}`}
                            className="w-4 h-4 accent-[var(--accent)] rounded"
                          />
                        </td>
                      )}
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[12px] tabular-nums">
                        <span className="text-[var(--text-primary)]">{formatShortDate(session.timestamp)}</span>
                        <span className="block text-[11px] text-[var(--text-muted)]">
                          {new Date(session.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-medium text-[var(--text-primary)] tabular-nums">
                        {session.wpm.toFixed(0)}
                      </td>
                      <td className={`py-3 px-3 text-right font-mono font-medium tabular-nums ${accTone}`}>
                        {session.accuracy.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[12px] text-[var(--text-muted)] hidden md:table-cell tabular-nums">
                        {formatDuration(session.duration)}
                      </td>
                      <td className="py-3 px-3 text-[var(--text-secondary)] whitespace-nowrap">
                        {session.language}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[12px] text-[var(--text-muted)] hidden lg:table-cell tabular-nums">
                        {session.linesTyped || 0}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[12px] text-[var(--text-muted)] hidden sm:table-cell tabular-nums">
                        {session.errors}
                      </td>
                      {!isSelectMode && (
                        <td className="py-3 px-4 text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="!w-8 !h-8 text-[var(--text-muted)] hover:text-[var(--danger)]"
                            aria-label={`Delete session from ${formatShortDate(session.timestamp)}`}
                            onClick={() => setDeleteConfirmation({ type: 'single', timestamp: session.timestamp })}
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-14 px-4">
            <p className="text-[15px] font-medium text-[var(--text-primary)] mb-1">
              No practice history yet
            </p>
            <p className="text-[13.5px] text-[var(--text-muted)] mb-5">
              Complete a session to see it logged here.
            </p>
            <Button onClick={() => navigateTo('practice')}>Start practicing</Button>
          </div>
        )}
      </Card>

      <ConfirmationModal
        isOpen={!!deleteConfirmation}
        onClose={() => setDeleteConfirmation(null)}
        title={
          deleteConfirmation?.type === 'all'
            ? 'Delete all history'
            : deleteConfirmation?.type === 'selected'
            ? `Delete ${selectedItems.size} session${selectedItems.size > 1 ? 's' : ''}`
            : 'Delete session'
        }
        message={
          deleteConfirmation?.type === 'all' ? (
            <span>
              Are you sure you want to delete all practice history? This action cannot be undone.
              <br />
              <br />
              You can{' '}
              <button type="button" className="text-[var(--accent)] hover:underline font-medium" onClick={handleExportData}>
                export a backup
              </button>{' '}
              first.
            </span>
          ) : deleteConfirmation?.type === 'selected' ? (
            `Are you sure you want to delete ${selectedItems.size} selected session${selectedItems.size > 1 ? 's' : ''}?`
          ) : (
            'Are you sure you want to delete this practice session?'
          )
        }
        buttons={[
          { label: 'Cancel', onClick: () => setDeleteConfirmation(null), variant: 'secondary' },
          { label: 'Delete', onClick: handleDeleteConfirm, variant: 'destructive' },
        ]}
      />
    </div>
  );
};

export default HistoryPage;
