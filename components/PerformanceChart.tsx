import React, { useContext } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { AppContext } from '../context/AppContext';
import { formatShortDate } from '../utils/dateUtils';

interface PerformanceChartProps {
  data: any[];
  xDataKey?: string;
  xAxisConfig?: {
    type?: 'number' | 'category';
    domain?: [number | string, number | string];
    ticks?: any[];
    tickFormatter?: (value: any, index: number) => string;
  };
}

const formatDuration = (seconds?: number) => {
  if (seconds === undefined || isNaN(seconds)) return '0s';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}m ${s}s`;
};

const CustomTooltip: React.FC<any> = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  const data = payload[0].payload;
  const dateLabel =
    typeof label === 'number'
      ? `${formatShortDate(label)}, ${new Date(label).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`
      : label;

  return (
    <div className="p-3 bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-control shadow-popover text-[12px] min-w-[160px]">
      <p className="font-mono font-medium mb-2 text-[var(--text-primary)] border-b border-[var(--border-hairline)] pb-1.5">
        {dateLabel}
      </p>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex justify-between gap-4 text-[var(--accent)]">
          <span>WPM</span>
          <span className="font-semibold">{data.wpm}</span>
        </div>
        <div className="flex justify-between gap-4 text-[var(--text-secondary)]">
          <span>Accuracy</span>
          <span className="font-semibold">{Number(data.accuracy).toFixed(1)}%</span>
        </div>
        {data.errors !== undefined && (
          <div className="flex justify-between gap-4 text-[var(--danger)]">
            <span>Errors</span>
            <span className="font-semibold">{data.errors}</span>
          </div>
        )}
        {data.duration !== undefined && (
          <div className="flex justify-between gap-4 text-[var(--text-muted)]">
            <span>Duration</span>
            <span className="font-semibold">{formatDuration(data.duration)}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export const PerformanceChart: React.FC<PerformanceChartProps> = ({
  data,
  xDataKey = 'date',
  xAxisConfig,
}) => {
  const context = useContext(AppContext);
  const isDark = context?.theme === 'dark';

  // Use explicit hex values (not CSS vars) so SVG always renders reliably in all browsers
  const colors = isDark
    ? {
        wpm: '#34d399',
        acc: '#8b95a5',
        grid: 'rgba(236, 239, 244, 0.08)',
        axis: '#7e8896',
        border: 'rgba(236, 239, 244, 0.12)',
        dotStroke: '#15181c',
      }
    : {
        wpm: '#0f766e',
        acc: '#52525b',
        grid: 'rgba(24, 24, 27, 0.08)',
        axis: '#63636b',
        border: 'rgba(24, 24, 27, 0.12)',
        dotStroke: '#ffffff',
      };

  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-[240px] text-[var(--text-muted)] text-[13.5px]">
        Complete a session to plot performance trends.
      </div>
    );
  }

  return (
    <div className="w-full h-[250px] sm:h-[290px] min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 4 }}>
          <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey={xDataKey}
            type={xAxisConfig?.type || 'category'}
            domain={xAxisConfig?.domain}
            ticks={xAxisConfig?.ticks}
            tickFormatter={xAxisConfig?.tickFormatter}
            minTickGap={28}
            interval="preserveStartEnd"
            tick={{ fontSize: 11, fill: colors.axis, fontFamily: 'JetBrains Mono, monospace' }}
            tickMargin={10}
            axisLine={{ stroke: colors.border }}
            tickLine={false}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 11, fill: colors.axis, fontFamily: 'JetBrains Mono, monospace' }}
            domain={[0, 'dataMax + 10']}
            width={40}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fontSize: 11, fill: colors.axis, fontFamily: 'JetBrains Mono, monospace' }}
            domain={[0, 100]}
            width={36}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend
            wrapperStyle={{
              fontSize: '12px',
              paddingTop: '12px',
              fontFamily: 'IBM Plex Sans, sans-serif',
            }}
            iconType="plainline"
          />
          <Line
            yAxisId="left"
            type="monotone"
            dataKey="wpm"
            name="WPM"
            stroke={colors.wpm}
            strokeWidth={2.25}
            dot={data.length <= 20 ? { r: 3, strokeWidth: 0, fill: colors.wpm } : false}
            activeDot={{ r: 5, strokeWidth: 2, stroke: colors.dotStroke, fill: colors.wpm }}
            isAnimationActive={false}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="accuracy"
            name="Accuracy (%)"
            stroke={colors.acc}
            strokeWidth={1.75}
            strokeDasharray="4 4"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: colors.dotStroke, fill: colors.acc }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
