import React, { useContext, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { AppContext } from '../context/AppContext';

export interface LanguageFocusItem {
  name: string;
  value: number; // duration in seconds
  percent: number;
}

interface LanguageFocusChartProps {
  data: LanguageFocusItem[];
  formatDuration: (seconds: number) => string;
}

// Explicit hex palettes (never CSS vars inside Recharts SVG) for reliable rendering
const LIGHT_PALETTE = [
  '#0f766e', // deep teal (primary accent)
  '#2563eb', // editorial blue
  '#d97706', // warm amber
  '#059669', // emerald
  '#6366f1', // indigo
  '#94a3b8', // muted slate ("Other")
];

const DARK_PALETTE = [
  '#34d399', // mint (primary accent)
  '#60a5fa', // soft blue
  '#fbbf24', // warm amber
  '#2dd4bf', // teal
  '#a78bfa', // soft violet
  '#64748b', // muted slate ("Other")
];

export const LanguageFocusChart: React.FC<LanguageFocusChartProps> = ({
  data,
  formatDuration,
}) => {
  const context = useContext(AppContext);
  const isDark = context?.theme === 'dark';
  const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const totalSeconds = useMemo(
    () => data.reduce((sum, item) => sum + item.value, 0),
    [data]
  );

  // Keep top 5 slices clean; group remaining languages into "Other"
  const chartData = useMemo(() => {
    const items =
      data.length <= 5
        ? data
        : [
            ...data.slice(0, 5),
            {
              name: 'Other',
              value: data.slice(5).reduce((sum, d) => sum + d.value, 0),
              percent: data.slice(5).reduce((sum, d) => sum + d.percent, 0),
            },
          ];

    return items.map((item, idx) => ({
      ...item,
      color:
        item.name === 'Other'
          ? palette[palette.length - 1]
          : palette[idx % (palette.length - 1)],
    }));
  }, [data, palette]);

  if (data.length === 0) {
    return (
      <p className="text-[13px] text-[var(--text-muted)]">
        No language data yet.
      </p>
    );
  }

  const activeItem = activeIndex !== null ? chartData[activeIndex] : null;

  return (
    <div className="flex flex-col gap-3">
      {/* Donut Chart */}
      <div className="relative h-[168px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={48}
              outerRadius={72}
              paddingAngle={chartData.length > 1 ? 2 : 0}
              cornerRadius={chartData.length > 1 ? 3 : 0}
              stroke="none"
              isAnimationActive={false}
              onMouseEnter={(_, index) => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
            >
              {chartData.map((entry, idx) => (
                <Cell
                  key={entry.name}
                  fill={entry.color}
                  fillOpacity={activeIndex === null || activeIndex === idx ? 1 : 0.35}
                  style={{ cursor: 'pointer', transition: 'fill-opacity 150ms ease' }}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>

        {/* Center Summary — Always visible: shows total by default, or hovered slice details */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          {activeItem ? (
            <>
              <span
                className="w-2 h-2 rounded-full mb-1"
                style={{ backgroundColor: activeItem.color }}
              />
              <span className="font-mono tabular-nums text-[15px] font-semibold leading-none text-[var(--text-primary)]">
                {activeItem.percent.toFixed(1)}%
              </span>
              <span className="text-[11px] font-medium text-[var(--text-secondary)] mt-1 max-w-[82px] truncate">
                {activeItem.name}
              </span>
            </>
          ) : (
            <>
              <span className="font-mono tabular-nums text-[16px] font-semibold leading-none text-[var(--text-primary)]">
                {formatDuration(totalSeconds)}
              </span>
              <span className="text-[11px] text-[var(--text-muted)] mt-1">
                {data.length} {data.length === 1 ? 'lang' : 'langs'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Compact Color Legend (hovering a row also highlights the slice) */}
      <div className="space-y-1">
        {chartData.map((item, idx) => {
          const isActive = activeIndex === idx;
          return (
            <div
              key={item.name}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseLeave={() => setActiveIndex(null)}
              className={`flex items-center justify-between gap-2 text-[12.5px] px-1.5 py-0.5 -mx-1.5 rounded-[5px] cursor-default transition-colors ${
                isActive ? 'bg-[var(--bg-subtle)]' : ''
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="font-medium text-[var(--text-primary)] truncate">
                  {item.name}
                </span>
              </div>
              <span className="font-mono text-[11.5px] text-[var(--text-muted)] tabular-nums shrink-0">
                {formatDuration(item.value)} · {item.percent.toFixed(0)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
