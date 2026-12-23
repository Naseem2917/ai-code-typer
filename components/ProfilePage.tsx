import React, { useContext, useMemo, useState } from 'react';
import { Pencil, ArrowRight, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppContext } from '../context/AppContext';
import { Card } from './ui/Card';
import { Stat } from './ui/Stat';
import { Button } from './ui/Button';
import { Keycap } from './ui/Keycap';
import { ActivityHeatmap } from './ActivityHeatmap';
import { PerformanceChart } from './PerformanceChart';
import { BadgeDisplay } from './BadgeDisplay';
import {
  calculateLevel,
  getAllBadges,
  getWeakestKeys,
  getHeatmapData,
  getPerformanceData,
  LEVELS,
} from '../utils/profileUtils';
import { EditProfileModal } from './EditProfileModal';

const formatDuration = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
};

const displayKey = (key: string) => {
  if (key === ' ') return 'Space';
  if (key === '\n') return '↵';
  if (key === '\t') return 'Tab';
  return key;
};

export const ProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const appContext = useContext(AppContext);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);

  if (!appContext) throw new Error('AppContext not found');
  const { practiceHistory, keyErrorStats, keyAttemptStats, navigateTo } = appContext;

  const stats = useMemo(() => {
    if (practiceHistory.length === 0) {
      return { bestWpm: 0, avgAccuracy: 0, totalSessions: 0, totalDuration: 0 };
    }
    const bestWpm = Math.max(0, ...practiceHistory.map((s) => s.wpm));
    const totalAccuracy = practiceHistory.reduce((acc, curr) => acc + curr.accuracy, 0);
    const avgAccuracy = parseFloat((totalAccuracy / practiceHistory.length).toFixed(1));
    const totalDuration = practiceHistory.reduce((acc, curr) => acc + curr.duration, 0);
    return { bestWpm, avgAccuracy, totalSessions: practiceHistory.length, totalDuration };
  }, [practiceHistory]);

  const levelData = useMemo(() => calculateLevel(stats.totalSessions), [stats.totalSessions]);
  const heatmapData = useMemo(() => getHeatmapData(practiceHistory), [practiceHistory]);
  const performanceData = useMemo(() => getPerformanceData(practiceHistory), [practiceHistory]);
  const badges = useMemo(() => getAllBadges(practiceHistory), [practiceHistory]);
  const weakestKeys = useMemo(
    () => getWeakestKeys(keyErrorStats, keyAttemptStats),
    [keyErrorStats, keyAttemptStats]
  );

  const handleLogout = async () => {
    await logout();
    window.location.reload();
  };

  if (!user) {
    return (
      <div className="max-w-[460px] mx-auto px-4 py-20 text-center">
        <Card className="p-8">
          <h1 className="text-[22px] font-semibold text-[var(--text-primary)] mb-2">
            Not signed in
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Sign in with Google from the header to sync your practice history across devices.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Identity Card */}
      <Card className="p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row gap-5 sm:gap-6 items-start sm:items-center">
          <div className="relative shrink-0">
            <img
              src={
                user.photoURL ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || 'U')}&background=18181b&color=ffffff`
              }
              alt={user.displayName || 'User'}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallback) {
                  img.dataset.fallback = '1';
                  img.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || 'U')}&background=18181b&color=ffffff`;
                }
              }}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border border-[var(--border-strong)] object-cover"
            />
            <span className="absolute -bottom-1 -right-1 px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-strong)] font-mono text-[10.5px] font-medium text-[var(--accent)]">
              L{LEVELS.indexOf(levelData.currentLevel)}
            </span>
          </div>

          <div className="flex-1 min-w-0 w-full space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] truncate">
                  {user.displayName || 'Developer'}
                </h1>
                <p className="font-mono text-[12.5px] text-[var(--accent)] mt-0.5">
                  {levelData.currentLevel.name}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setIsEditProfileOpen(true)}>
                <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                Edit profile
              </Button>
            </div>

            <div className="space-y-1.5 max-w-lg">
              <div className="flex justify-between text-[12px] text-[var(--text-muted)] font-mono tabular-nums">
                <span>
                  {levelData.nextLevel ? `Next: ${levelData.nextLevel.name}` : 'Max level reached'}
                </span>
                <span>{levelData.progress.toFixed(0)}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${levelData.progress}%` }}
                />
              </div>
              {levelData.nextLevel && (
                <p className="text-[12px] text-[var(--text-muted)]">
                  {levelData.nextLevel.minTests - stats.totalSessions} more sessions to level up
                </p>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Real Stats Row (no fabricated percentile) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat framed label="Best WPM" value={stats.bestWpm} tone="accent" />
        <Stat framed label="Avg accuracy" value={`${stats.avgAccuracy}%`} />
        <Stat framed label="Total time" value={formatDuration(stats.totalDuration)} />
        <Stat framed label="Sessions" value={stats.totalSessions} />
      </div>

      {/* Heatmap */}
      <Card className="p-5 overflow-x-auto">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)] mb-4">
          Activity heatmap
        </h2>
        <ActivityHeatmap data={heatmapData} />
      </Card>

      {/* Performance + Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-8 p-5 min-w-0">
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)] mb-4">
            Recent performance
          </h2>
          <PerformanceChart data={performanceData} />
        </Card>

        <div className="lg:col-span-4 space-y-5">
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)] mb-4">
              Weakest keys
            </h2>
            {weakestKeys.length > 0 ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2.5">
                  {weakestKeys.map((k) => (
                    <div
                      key={k.key}
                      className="flex flex-col items-center gap-1"
                      title={`${k.errors} errors / ${k.attempts} attempts`}
                    >
                      <Keycap className="text-[13px] min-w-[2.25rem] h-9 px-2 text-[var(--danger)] border-[var(--danger)]/40 bg-[var(--danger-soft)]">
                        {displayKey(k.key)}
                      </Keycap>
                      <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                        {k.rate.toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    const keysToPractice = weakestKeys.map((k) => k.key);
                    navigateTo('practice');
                    appContext.startTargetedSession(keysToPractice, { length: 'medium', level: 'medium' });
                  }}
                >
                  Practice weak keys
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </Button>
              </div>
            ) : (
              <p className="text-[13px] text-[var(--text-muted)]">No weak keys flagged yet.</p>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Badges</h2>
              <span className="font-mono text-[11.5px] text-[var(--text-muted)] tabular-nums">
                {badges.filter((b) => b.earned).length} / {badges.length}
              </span>
            </div>
            <BadgeDisplay badges={badges} />
          </Card>
        </div>
      </div>

      {/* Sign out */}
      <div className="pt-4 border-t border-[var(--border-hairline)] flex justify-center">
        <Button
          variant="ghost"
          size="sm"
          className="text-[var(--text-muted)] hover:text-[var(--danger)]"
          onClick={handleLogout}
        >
          <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
          Sign out
        </Button>
      </div>

      <EditProfileModal isOpen={isEditProfileOpen} onClose={() => setIsEditProfileOpen(false)} />
    </div>
  );
};
