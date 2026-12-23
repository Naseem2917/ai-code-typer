import React, { useContext, useMemo, useState, useRef, useCallback, useEffect } from 'react';
import { Pencil, Trash2, Upload, Download, ArrowRight } from 'lucide-react';
import { AppContext } from '../context/AppContext';
import { Card } from './ui/Card';
import { Stat } from './ui/Stat';
import { Button } from './ui/Button';
import { Keycap } from './ui/Keycap';
import { GoalsModal } from './GoalsModal';
import { SegmentedControl } from './ui/SegmentedControl';
import { exportAllData, importData } from '../services/dataService';
import { PerformanceChart } from './PerformanceChart';
import { LanguageFocusChart } from './LanguageFocusChart';
import { useAccessKey } from '../hooks/useAccessKey';
import { ConfirmationModal } from './ui/ConfirmationModal';
import { Modal } from './ui/Modal';
import { formatShortDate } from '../utils/dateUtils';

const formatSessionDuration = (totalSeconds: number) => {
  if (isNaN(totalSeconds) || totalSeconds < 0) return '0m 00s';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
};

const formatDuration = (totalSeconds: number) => {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
};

const displayKey = (key: string): string => {
  switch (key) {
    case ' ':
      return 'Space';
    case '\n':
      return '↵';
    case '\t':
      return 'Tab';
    default:
      return key;
  }
};

const DashboardPage: React.FC = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('AppContext not found');

  const {
    practiceHistory,
    keyErrorStats,
    keyAttemptStats,
    wpmGoal,
    accuracyGoal,
    timeGoal,
    dailyPracticeTime,
    setGoals,
    navigateTo,
    startTargetedSession,
    showAlert,
    reloadDataFromStorage,
    deletePracticeSession,
    openSetupModal,
    isSetupModalOpen,
  } = context;

  const [isGoalsModalOpen, setIsGoalsModalOpen] = useState(false);
  const [isErrorModalOpen, setIsErrorModalOpen] = useState(false);
  const [timeFilter, setTimeFilter] = useState<'24h' | '7d' | '30d' | 'all'>('all');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importConfirmation, setImportConfirmation] = useState<{ fileContent: string } | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<{ type: 'single' | 'all'; timestamp?: number } | null>(null);
  const [deletingTimestamp, setDeletingTimestamp] = useState<number | null>(null);
  const startButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (practiceHistory.length === 0) {
      startButtonRef.current?.focus();
    }
  }, [practiceHistory.length]);

  useAccessKey('2', () => setTimeFilter('24h'), { disabled: isGoalsModalOpen || isSetupModalOpen });
  useAccessKey('7', () => setTimeFilter('7d'), { disabled: isGoalsModalOpen || isSetupModalOpen });
  useAccessKey('3', () => setTimeFilter('30d'), { disabled: isGoalsModalOpen || isSetupModalOpen });
  useAccessKey('a', () => setTimeFilter('all'), { disabled: isGoalsModalOpen || isSetupModalOpen });

  const handleExportData = useCallback(() => {
    try {
      exportAllData({ practiceHistory, keyErrorStats, keyAttemptStats });
      showAlert('Data exported successfully', 'info');
    } catch {
      showAlert('Failed to export data', 'error');
    }
  }, [showAlert, practiceHistory, keyErrorStats, keyAttemptStats]);

  const handleImportClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  useAccessKey('E', handleExportData, { disabled: isGoalsModalOpen || isSetupModalOpen });
  useAccessKey('I', handleImportClick, { disabled: isGoalsModalOpen || isSetupModalOpen });

  const finishImport = (fileContent: string, mode: 'merge' | 'replace') => {
    try {
      importData(fileContent, mode);
      reloadDataFromStorage();
      showAlert('Data imported successfully. Refresh if history looks stale.', 'info', 6000);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'An unknown error occurred.';
      showAlert(`Import failed: ${message}`, 'error');
    }
  };

  const handleFileImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const fileContent = e.target?.result as string;
      if (!fileContent) {
        showAlert('File is empty or could not be read', 'error');
        return;
      }
      const existingHistory = localStorage.getItem('practiceHistory');
      const hasExistingHistory = existingHistory && JSON.parse(existingHistory).length > 0;
      if (hasExistingHistory) setImportConfirmation({ fileContent });
      else finishImport(fileContent, 'replace');
      if (event.target) event.target.value = '';
    };
    reader.onerror = () => {
      showAlert('Error reading selected file', 'error');
      if (event.target) event.target.value = '';
    };
    reader.readAsText(file);
  };

  const handleImportConfirm = (mode: 'merge' | 'replace') => {
    if (importConfirmation) finishImport(importConfirmation.fileContent, mode);
    setImportConfirmation(null);
  };

  const handleDeleteConfirm = () => {
    if (deleteConfirmation?.type === 'single' && deleteConfirmation.timestamp) {
      const ts = deleteConfirmation.timestamp;
      setDeletingTimestamp(ts);
      setTimeout(() => {
        deletePracticeSession(ts);
        showAlert('Session deleted', 'info');
        setDeleteConfirmation(null);
        setDeletingTimestamp(null);
      }, 200);
    } else if (deleteConfirmation?.type === 'all') {
      localStorage.clear();
      window.location.reload();
    }
  };

  const filteredHistory = useMemo(() => {
    const now = Date.now();
    if (timeFilter === '24h') return practiceHistory.filter((p) => now - p.timestamp < 24 * 60 * 60 * 1000);
    if (timeFilter === '7d') return practiceHistory.filter((p) => now - p.timestamp < 7 * 24 * 60 * 60 * 1000);
    if (timeFilter === '30d') return practiceHistory.filter((p) => now - p.timestamp < 30 * 24 * 60 * 60 * 1000);
    return practiceHistory;
  }, [practiceHistory, timeFilter]);

  const recentSessions = useMemo(
    () => filteredHistory.slice().sort((a, b) => b.timestamp - a.timestamp).slice(0, 6),
    [filteredHistory]
  );

  const overallStats = useMemo(() => {
    if (filteredHistory.length === 0) {
      return { avgWpm: 0, avgAccuracy: 0, totalDuration: 0, sessions: 0, bestWpm: 0, totalLines: 0, totalErrors: 0 };
    }
    const totalWpm = filteredHistory.reduce((acc, curr) => acc + curr.wpm, 0);
    const totalAccuracy = filteredHistory.reduce((acc, curr) => acc + curr.accuracy, 0);
    const totalDuration = filteredHistory.reduce((acc, curr) => acc + curr.duration, 0);
    const bestWpm = Math.max(0, ...filteredHistory.map((s) => s.wpm));
    const totalLines = filteredHistory.reduce((acc, curr) => acc + (curr.linesTyped || 0), 0);
    const totalErrors = filteredHistory.reduce((acc, curr) => acc + curr.errors, 0);

    return {
      avgWpm: Math.round(totalWpm / filteredHistory.length),
      avgAccuracy: parseFloat((totalAccuracy / filteredHistory.length).toFixed(1)),
      totalDuration,
      sessions: filteredHistory.length,
      bestWpm,
      totalLines,
      totalErrors,
    };
  }, [filteredHistory]);

  const sortedErrorStats = useMemo(() => {
    if (practiceHistory.length === 0) return [];
    return Object.entries(keyErrorStats)
      .map(([key, errors]) => {
        const attempts = keyAttemptStats[key] || errors;
        const numericErrors = Number(errors);
        const numericAttempts = Number(attempts);
        const errorRate = numericAttempts > 0 ? (numericErrors / numericAttempts) * 100 : 0;
        return { key, errors: numericErrors, attempts: numericAttempts, errorRate };
      })
      .filter((item) => item.errors > 0)
      .sort((a, b) => b.errorRate - a.errorRate);
  }, [keyErrorStats, keyAttemptStats, practiceHistory]);

  const errorAnalysis = useMemo(() => sortedErrorStats.slice(0, 5), [sortedErrorStats]);

  const languageFocus = useMemo(() => {
    if (filteredHistory.length === 0) return [];
    const focusMap: Record<string, number> = {};
    filteredHistory.forEach((session) => {
      focusMap[session.language] = (focusMap[session.language] || 0) + session.duration;
    });
    const total = Object.values(focusMap).reduce((sum, v) => sum + v, 0);
    return Object.entries(focusMap)
      .map(([name, value]) => ({
        name,
        value,
        percent: total > 0 ? (value / total) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [filteredHistory]);

  const handleStartTargetedPractice = () => {
    const keysToPractice = errorAnalysis.map((k) => k.key);
    if (keysToPractice.length > 0) {
      navigateTo('practice');
      startTargetedSession(keysToPractice, { length: 'medium', level: 'medium' });
    }
  };

  const graphConfig = useMemo(() => {
    const now = new Date();
    const sortedData = filteredHistory.slice().sort((a, b) => a.timestamp - b.timestamp);

    let xAxisType: 'number' | 'category' = 'number';
    let domain: [number | string, number | string] = ['auto', 'auto'];
    let ticks: number[] | undefined = undefined;
    let tickFormatter: (value: any, index: number) => string = (value) => formatShortDate(value);

    const smartFormatter = (ts: number) => {
      const d = new Date(ts);
      return `${d.getDate()}/${d.getMonth() + 1}`;
    };

    switch (timeFilter) {
      case '24h':
        domain = [now.getTime() - 24 * 60 * 60 * 1000, now.getTime()];
        tickFormatter = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        ticks = Array.from({ length: 5 }, (_, i) => now.getTime() - i * 6 * 60 * 60 * 1000).reverse();
        break;
      case '7d': {
        const start = new Date(now);
        start.setDate(now.getDate() - 6);
        start.setHours(0, 0, 0, 0);
        domain = [start.getTime(), now.getTime()];
        ticks = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(start);
          d.setDate(d.getDate() + i);
          return d.getTime();
        });
        tickFormatter = smartFormatter;
        break;
      }
      case '30d': {
        const start = new Date(now);
        start.setDate(now.getDate() - 29);
        start.setHours(0, 0, 0, 0);
        domain = [start.getTime(), now.getTime()];
        ticks = Array.from({ length: 6 }, (_, i) => {
          const d = new Date(start);
          d.setDate(d.getDate() + i * 6);
          return d.getTime();
        });
        tickFormatter = smartFormatter;
        break;
      }
      case 'all': {
        xAxisType = 'category';
        domain = ['auto', 'auto'];
        tickFormatter = (value) => {
          const d = new Date(value);
          return `${d.getDate()}/${d.getMonth() + 1}`;
        };
        break;
      }
    }

    return { data: sortedData, xAxisType, xDataKey: 'timestamp', domain, ticks, tickFormatter };
  }, [filteredHistory, timeFilter]);

  const timeGoalInSeconds = timeGoal * 60;
  const wpmProgress = wpmGoal > 0 ? Math.min(100, (overallStats.avgWpm / wpmGoal) * 100) : 0;
  const accuracyProgress = accuracyGoal > 0 ? Math.min(100, (overallStats.avgAccuracy / accuracyGoal) * 100) : 0;
  const timeProgress = timeGoalInSeconds > 0 ? Math.min(100, (dailyPracticeTime / timeGoalInSeconds) * 100) : 0;

  const wpmGoalAchieved = overallStats.avgWpm > wpmGoal;
  const accuracyGoalAchieved = overallStats.avgAccuracy >= accuracyGoal;
  const timeGoalAchieved = dailyPracticeTime > timeGoalInSeconds;

  const newWpmGoal = wpmGoalAchieved ? Math.floor(overallStats.avgWpm / 10) * 10 + 10 : wpmGoal;
  const wpmIncreaseAmount = newWpmGoal - wpmGoal;
  const newTimeGoal = timeGoalAchieved ? Math.floor(dailyPracticeTime / 60 / 5) * 5 + 5 : timeGoal;
  const timeIncreaseAmount = newTimeGoal - timeGoal;
  const accuracyIncreaseAmount = Math.min(5, 100 - accuracyGoal);

  if (practiceHistory.length === 0) {
    return (
      <div className="max-w-[560px] mx-auto px-4 py-20 text-center">
        <div className="surface-card rounded-panel p-8 sm:p-10">
          <h1 className="text-[24px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] mb-2">
            Dashboard
          </h1>
          <p className="text-[14.5px] text-[var(--text-secondary)] mb-7">
            No completed practice sessions yet. Start typing to build your metrics, or import a JSON backup.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button ref={startButtonRef} variant="primary" onClick={openSetupModal}>
              Start practicing
            </Button>
            <Button variant="outline" onClick={handleImportClick} accessKeyChar="I" title="Import data (Alt+I)">
              <Upload className="w-4 h-4" strokeWidth={1.75} />
              Import data
            </Button>
          </div>
          <input type="file" ref={fileInputRef} className="hidden" accept=".json,application/json" onChange={handleFileImport} />
        </div>
      </div>
    );
  }

  const filterOptions = [
    { label: '24h', value: '24h' },
    { label: '7d', value: '7d' },
    { label: '30d', value: '30d' },
    { label: 'All', value: 'all' },
  ];

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center justify-between lg:justify-start gap-3">
          <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Dashboard
          </h1>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleImportClick} title="Import data (Alt+I)" accessKeyChar="I">
              <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
              Import
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportData} title="Export data (Alt+E)" accessKeyChar="E">
              <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
              Export
            </Button>
          </div>
        </div>
        <div className="w-full sm:w-auto sm:min-w-[260px]">
          <SegmentedControl
            options={filterOptions}
            selectedValue={timeFilter}
            onSelect={(value) => setTimeFilter(value)}
            accessKeyChars={['2', '7', '3', 'A']}
            disabled={isSetupModalOpen}
          />
        </div>
      </div>

      {filteredHistory.length === 0 ? (
        <Card className="p-10 text-center text-[14px] text-[var(--text-muted)]">
          No practice sessions found for this time range.
        </Card>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            <Stat framed label="Avg WPM" value={overallStats.avgWpm} tone="accent" />
            <Stat framed label="Avg accuracy" value={`${overallStats.avgAccuracy}%`} />
            <Stat framed label="Best WPM" value={overallStats.bestWpm} />
            <Stat framed label="Practice time" value={formatDuration(overallStats.totalDuration)} />
            <Stat framed label="Lines typed" value={overallStats.totalLines} />
            <Stat
              framed
              label="Total errors"
              value={overallStats.totalErrors}
              tone={overallStats.totalErrors > 0 ? 'default' : 'success'}
            />
          </div>

          {/* Primary Analytics Grid: 2/3 Chart + 1/3 Goals & Language Focus */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-8 p-5 flex flex-col min-w-0">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Performance trend
                </h2>
                <span className="font-mono text-[11.5px] text-[var(--text-muted)] tabular-nums">
                  {filteredHistory.length} session{filteredHistory.length === 1 ? '' : 's'}
                </span>
              </div>
              <PerformanceChart
                data={graphConfig.data}
                xDataKey={graphConfig.xDataKey}
                xAxisConfig={{
                  type: graphConfig.xAxisType,
                  domain: graphConfig.domain,
                  ticks: graphConfig.ticks,
                  tickFormatter: graphConfig.tickFormatter,
                }}
              />
            </Card>

            <div className="lg:col-span-4 flex flex-col gap-5 min-w-0">
              {/* Goals */}
              <Card className="p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Goals</h2>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="!w-8 !h-8"
                    aria-label="Edit goals"
                    onClick={() => setIsGoalsModalOpen(true)}
                  >
                    <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </Button>
                </div>

                <div className="space-y-4">
                  {/* Daily Time */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                      <span className="text-[var(--text-secondary)]">Daily time</span>
                      <div className="flex items-center gap-2 font-mono tabular-nums text-[12px]">
                        <span className="text-[var(--text-primary)]">
                          {formatSessionDuration(dailyPracticeTime)} / {timeGoal}m
                        </span>
                        {timeGoalAchieved && timeIncreaseAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => setGoals(wpmGoal, accuracyGoal, newTimeGoal)}
                            className="text-[var(--accent)] hover:underline font-medium"
                          >
                            +{timeIncreaseAmount}m
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          dailyPracticeTime >= timeGoalInSeconds ? 'bg-[var(--success)]' : 'bg-[var(--accent)]'
                        }`}
                        style={{ width: `${timeProgress}%` }}
                      />
                    </div>
                  </div>

                  {/* WPM */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                      <span className="text-[var(--text-secondary)]">WPM target</span>
                      <div className="flex items-center gap-2 font-mono tabular-nums text-[12px]">
                        <span className="text-[var(--text-primary)]">
                          {overallStats.avgWpm} / {wpmGoal}
                        </span>
                        {wpmGoalAchieved && wpmIncreaseAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => setGoals(newWpmGoal, accuracyGoal, timeGoal)}
                            className="text-[var(--accent)] hover:underline font-medium"
                          >
                            +{wpmIncreaseAmount}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          overallStats.avgWpm >= wpmGoal ? 'bg-[var(--success)]' : 'bg-[var(--accent)]'
                        }`}
                        style={{ width: `${wpmProgress}%` }}
                      />
                    </div>
                  </div>

                  {/* Accuracy */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                      <span className="text-[var(--text-secondary)]">Accuracy target</span>
                      <div className="flex items-center gap-2 font-mono tabular-nums text-[12px]">
                        <span className="text-[var(--text-primary)]">
                          {overallStats.avgAccuracy}% / {accuracyGoal}%
                        </span>
                        {accuracyGoalAchieved && accuracyIncreaseAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => setGoals(wpmGoal, accuracyGoal + accuracyIncreaseAmount, timeGoal)}
                            className="text-[var(--accent)] hover:underline font-medium"
                          >
                            +{accuracyIncreaseAmount}%
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          overallStats.avgAccuracy >= accuracyGoal ? 'bg-[var(--success)]' : 'bg-[var(--accent)]'
                        }`}
                        style={{ width: `${accuracyProgress}%` }}
                      />
                    </div>
                  </div>
                </div>
              </Card>

              {/* Language Focus — Theme-aware Donut Pie Chart */}
              <Card className="p-5 flex-1">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)] mb-3">
                  Language focus
                </h2>
                <LanguageFocusChart
                  data={languageFocus}
                  formatDuration={formatDuration}
                />
              </Card>
            </div>
          </div>

          {/* Bottom Grid: Error Analysis + Recent Sessions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-5 p-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Error analysis
                </h2>
                <div className="flex items-center gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => setIsErrorModalOpen(true)}>
                    View all
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleStartTargetedPractice}
                    disabled={errorAnalysis.length === 0}
                  >
                    Drill keys
                  </Button>
                </div>
              </div>

              {errorAnalysis.length > 0 ? (
                <div className="space-y-3.5">
                  {errorAnalysis.map((error) => (
                    <div key={error.key} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[12.5px]">
                        <Keycap>{displayKey(error.key)}</Keycap>
                        <span className="font-mono text-[11.5px] text-[var(--text-muted)] tabular-nums">
                          {error.errors}/{error.attempts} ({error.errorRate.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--danger)]"
                          style={{ width: `${Math.min(100, error.errorRate)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  {sortedErrorStats.length > 5 && (
                    <p className="text-[12px] text-[var(--text-muted)] pt-1">
                      {sortedErrorStats.length - 5} additional keys tracked
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[13.5px] text-[var(--text-muted)] py-6 text-center">
                  No significant key errors recorded yet.
                </p>
              )}
            </Card>

            <Card className="lg:col-span-7 p-0 overflow-hidden min-w-0 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[var(--border-hairline)]">
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Recent sessions
                </h2>
                <div className="flex items-center gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => navigateTo('history')}>
                    View all
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDeleteConfirmation({ type: 'all' })}
                    className="text-[var(--danger)] border-[var(--border-hairline)] hover:border-[var(--danger)]"
                  >
                    Clear all
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[12px] font-medium text-[var(--text-muted)]">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-3 text-right">WPM</th>
                      <th className="py-2.5 px-3 text-right">Accuracy</th>
                      <th className="py-2.5 px-3 hidden sm:table-cell">Language</th>
                      <th className="py-2.5 px-3 text-right hidden md:table-cell">Duration</th>
                      <th className="py-2.5 px-3 text-right hidden lg:table-cell">Errors</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                    {recentSessions.map((session) => (
                      <tr
                        key={session.id || session.timestamp}
                        className={`hover:bg-[var(--bg-subtle)] transition-[background-color,opacity] duration-150 ${
                          deletingTimestamp === session.timestamp ? 'opacity-30' : ''
                        }`}
                      >
                        <td className="py-2.5 px-4 font-mono text-[12px] text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                          {formatShortDate(session.timestamp)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-medium text-[var(--text-primary)] tabular-nums">
                          {session.wpm.toFixed(0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                          {session.accuracy.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3 text-[var(--text-secondary)] hidden sm:table-cell whitespace-nowrap">
                          {session.language}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[12px] text-[var(--text-muted)] hidden md:table-cell whitespace-nowrap tabular-nums">
                          {formatSessionDuration(session.duration)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[12px] text-[var(--text-muted)] hidden lg:table-cell tabular-nums">
                          {session.errors}
                        </td>
                        <td className="py-2.5 px-3 text-right">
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}

      <GoalsModal
        isOpen={isGoalsModalOpen}
        onClose={() => setIsGoalsModalOpen(false)}
        onSave={(wpm, acc, time) => {
          setGoals(wpm, acc, time);
          setIsGoalsModalOpen(false);
        }}
        currentWpmGoal={wpmGoal}
        currentAccuracyGoal={accuracyGoal}
        currentTimeGoal={timeGoal}
      />

      <Modal isOpen={isErrorModalOpen} onClose={() => setIsErrorModalOpen(false)} title="All key error stats">
        <div className="max-h-[60dvh] overflow-y-auto space-y-2.5 pr-1">
          {sortedErrorStats.length > 0 ? (
            sortedErrorStats.map((error) => (
              <div
                key={error.key}
                className="p-3.5 rounded-control bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Keycap className="text-[13px] px-2 py-1">{displayKey(error.key)}</Keycap>
                    <span className="font-mono text-[13px] font-medium text-[var(--danger)] tabular-nums">
                      {error.errorRate.toFixed(1)}%
                    </span>
                  </div>
                  <span className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                    {error.errors} err / {error.attempts} tries
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--danger)]"
                    style={{ width: `${Math.min(100, error.errorRate)}%` }}
                  />
                </div>
              </div>
            ))
          ) : (
            <p className="text-center text-[13.5px] text-[var(--text-muted)] py-6">
              No error data available.
            </p>
          )}
        </div>
        <div className="mt-5 flex justify-center">
          <Button variant="secondary" onClick={() => setIsErrorModalOpen(false)} accessKeyChar="C">
            Close
          </Button>
        </div>
      </Modal>

      <ConfirmationModal
        isOpen={!!importConfirmation}
        onClose={() => setImportConfirmation(null)}
        title="Import data"
        message="You have existing practice history. Would you like to merge or replace it?"
        buttons={[
          { label: 'Merge', onClick: () => handleImportConfirm('merge'), variant: 'primary' },
          { label: 'Replace', onClick: () => handleImportConfirm('replace'), variant: 'secondary' },
        ]}
      />

      <ConfirmationModal
        isOpen={!!deleteConfirmation}
        onClose={() => setDeleteConfirmation(null)}
        title={deleteConfirmation?.type === 'all' ? 'Delete all history' : 'Delete session'}
        message={
          deleteConfirmation?.type === 'all' ? (
            <span>
              Are you sure you want to delete all practice history? This action cannot be undone.
              <br />
              <br />
              You can{' '}
              <button
                type="button"
                className="text-[var(--accent)] hover:underline font-medium"
                onClick={handleExportData}
              >
                export a backup
              </button>{' '}
              first.
            </span>
          ) : (
            'Are you sure you want to delete this practice session?'
          )
        }
        buttons={[
          { label: 'Cancel', onClick: () => setDeleteConfirmation(null), variant: 'secondary' },
          { label: 'Delete', onClick: handleDeleteConfirm, variant: 'destructive' },
        ]}
      />

      <input type="file" ref={fileInputRef} className="hidden" accept=".json,application/json" onChange={handleFileImport} />
    </div>
  );
};

export default DashboardPage;
