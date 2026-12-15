import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FocusSession, FocusTag } from '../types/focus';
import {
  buildConsistencyGrid,
  buildDailySeries,
  buildTagBreakdown,
  formatMinutes,
  TAG_COLOR_PALETTE,
} from '../utils/focusEngine';

interface AnalyticsViewProps {
  sessions: FocusSession[];
  tags: FocusTag[];
  dailyGoalMinutes: number;
  currentStreak: number;
  isDark?: boolean;
}

const INTENSITY_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-slate-100 dark:bg-slate-900 border-slate-200/70 dark:border-slate-800',
  1: 'bg-teal-100 dark:bg-teal-950/80 border-teal-200/80 dark:border-teal-900',
  2: 'bg-teal-300 dark:bg-teal-800/80 border-teal-400/70 dark:border-teal-700',
  3: 'bg-teal-500 dark:bg-teal-600 border-teal-600/70 dark:border-teal-500',
  4: 'bg-slate-900 dark:bg-teal-400 border-slate-900 dark:border-teal-300',
};

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  sessions,
  tags,
  dailyGoalMinutes,
  currentStreak,
  isDark = true,
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(7);
  const [chartMode, setChartMode] = useState<'byTag' | 'total'>('byTag');

  const dailySeries = useMemo(
    () => buildDailySeries(sessions, rangeDays, new Date()),
    [sessions, rangeDays]
  );

  const rangeDateKeys = useMemo(
    () => new Set(dailySeries.map((d) => d.dateKey)),
    [dailySeries]
  );

  const rangeSessions = useMemo(
    () => sessions.filter((s) => rangeDateKeys.has(s.dateKey)),
    [sessions, rangeDateKeys]
  );

  const completedInRange = useMemo(
    () => rangeSessions.filter((s) => s.status === 'completed'),
    [rangeSessions]
  );

  const totalRangeMinutes = useMemo(
    () => completedInRange.reduce((sum, s) => sum + s.durationMinutes, 0),
    [completedInRange]
  );

  const dailyAverageMinutes = Math.round(totalRangeMinutes / rangeDays);

  const completionRate = useMemo(() => {
    if (rangeSessions.length === 0) return 100;
    return Math.round((completedInRange.length / rangeSessions.length) * 100);
  }, [rangeSessions, completedInRange]);

  const tagBreakdown = useMemo(
    () => buildTagBreakdown(rangeSessions, tags),
    [rangeSessions, tags]
  );

  const tagColors = useMemo(() => {
    const map = new Map<string, string>();
    tags.forEach((t) => map.set(t.name, t.color));
    tagBreakdown.forEach((item, idx) => {
      if (!map.has(item.tag)) {
        map.set(item.tag, TAG_COLOR_PALETTE[idx % TAG_COLOR_PALETTE.length]);
      }
    });
    return map;
  }, [tags, tagBreakdown]);

  // Distinct primary tags present in the active daily series for stacked bars
  const activeStackTags = useMemo(() => {
    const set = new Set<string>();
    dailySeries.forEach((pt) => {
      Object.keys(pt.byTag).forEach((k) => set.add(k));
    });
    return Array.from(set);
  }, [dailySeries]);

  const chartData = useMemo(
    () =>
      dailySeries.map((pt) => ({
        dateKey: pt.dateKey,
        label: rangeDays === 7 ? pt.dayName : pt.shortLabel,
        fullDate: pt.shortLabel,
        totalMinutes: pt.totalMinutes,
        ...pt.byTag,
      })),
    [dailySeries, rangeDays]
  );

  const consistencyGrid = useMemo(
    () => buildConsistencyGrid(sessions, dailyGoalMinutes, new Date()),
    [sessions, dailyGoalMinutes]
  );

  const gridStroke = isDark ? '#1E293B' : '#F1F5F9';
  const axisStroke = isDark ? '#334155' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = isDark
    ? {
        backgroundColor: '#0B1120',
        borderColor: '#334155',
        borderRadius: '8px',
        fontSize: '12px',
        color: '#F8FAFC',
      }
    : {
        backgroundColor: '#FFFFFF',
        borderColor: '#E2E8F0',
        borderRadius: '8px',
        fontSize: '12px',
        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
      };

  return (
    <div className="space-y-8">
      {/* Page Header & Range Control */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Daily Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track daily focus volume, tag allocation, and 28-day consistency.
          </p>
        </div>

        <div
          role="group"
          aria-label="Analytics date range"
          className="inline-flex items-center p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg self-start sm:self-auto"
        >
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                rangeDays === days
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {days} Days
            </button>
          ))}
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            Total focus ({rangeDays}d)
          </span>
          <span
            data-testid="kpi-total-focus"
            className="mt-2 block font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white"
          >
            {formatMinutes(totalRangeMinutes)}
          </span>
        </div>
        <div className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <span className="block text-xs text-slate-500 dark:text-slate-400">Daily average</span>
          <span className="mt-2 block font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {formatMinutes(dailyAverageMinutes)}
          </span>
        </div>
        <div className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <span className="block text-xs text-slate-500 dark:text-slate-400">Active streak</span>
          <span className="mt-2 block font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {currentStreak}d
          </span>
        </div>
        <div className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <span className="block text-xs text-slate-500 dark:text-slate-400">Completion rate</span>
          <span className="mt-2 block font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {completionRate}%
          </span>
        </div>
      </div>

      {/* Primary Daily Focus Chart */}
      <section
        aria-label="Daily focus chart"
        className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Daily Focus Time
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Minutes logged per day · Goal {formatMinutes(dailyGoalMinutes)}/day
            </p>
          </div>

          <div
            role="group"
            aria-label="Chart breakdown mode"
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setChartMode('byTag')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                chartMode === 'byTag'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              By Tag
            </button>
            <button
              type="button"
              onClick={() => setChartMode('total')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                chartMode === 'total'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Total
            </button>
          </div>
        </div>

        <div className="h-72 w-full" data-testid="daily-chart-container">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
              <XAxis
                dataKey="label"
                tick={{ fill: tickColor, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                axisLine={{ stroke: axisStroke }}
                tickLine={false}
                interval={rangeDays === 30 ? 3 : 0}
              />
              <YAxis
                tick={{ fill: tickColor, fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}m`}
              />
              <ReferenceLine
                y={dailyGoalMinutes}
                stroke="#64748B"
                strokeDasharray="4 4"
                label={{
                  value: `Goal ${formatMinutes(dailyGoalMinutes)}`,
                  position: 'insideTopRight',
                  fill: tickColor,
                  fontSize: 11,
                  fontFamily: 'IBM Plex Mono',
                }}
              />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(148, 163, 184, 0.08)' : '#F8FAFC' }}
                contentStyle={tooltipStyle}
                labelFormatter={(_, payload) =>
                  payload && payload[0]?.payload?.fullDate
                    ? String(payload[0].payload.fullDate)
                    : ''
                }
                formatter={(value: unknown, name: unknown) => [
                  formatMinutes(Number(value) || 0),
                  name === 'totalMinutes' ? 'Total Focus' : String(name),
                ]}
              />

              {chartMode === 'byTag' && activeStackTags.length > 0 ? (
                activeStackTags.map((tagName, idx) => (
                  <Bar
                    key={tagName}
                    dataKey={tagName}
                    stackId="focus"
                    fill={
                      tagColors.get(tagName) ||
                      TAG_COLOR_PALETTE[idx % TAG_COLOR_PALETTE.length]
                    }
                    radius={
                      idx === activeStackTags.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]
                    }
                    maxBarSize={rangeDays === 7 ? 42 : 24}
                  />
                ))
              ) : (
                <Bar
                  dataKey="totalMinutes"
                  fill={isDark ? '#2DD4BF' : '#0F172A'}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={rangeDays === 7 ? 42 : 24}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Clean inline legend */}
        {chartMode === 'byTag' && activeStackTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
            {activeStackTags.map((tagName, idx) => (
              <span key={tagName} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{
                    backgroundColor:
                      tagColors.get(tagName) ||
                      TAG_COLOR_PALETTE[idx % TAG_COLOR_PALETTE.length],
                  }}
                  aria-hidden="true"
                />
                <span>{tagName}</span>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Bottom 2-Column Analytics: Tag Allocation + 28-Day Rhythm */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Time by Tag */}
        <section
          aria-label="Time allocation by tag"
          className="lg:col-span-7 bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Time by Tag</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Share of focused minutes across your logged tags ({rangeDays}d)
            </p>
          </div>

          {tagBreakdown.length === 0 ? (
            <p className="py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
              Log tagged focus sessions to see your breakdown here.
            </p>
          ) : (
            <div className="space-y-5">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={tagBreakdown.slice(0, 6)}
                    layout="vertical"
                    margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
                  >
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="tag"
                      width={92}
                      tick={{ fill: isDark ? '#CBD5E1' : '#334155', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: isDark ? 'rgba(148, 163, 184, 0.08)' : '#F8FAFC' }}
                      formatter={(val: unknown) => [formatMinutes(Number(val) || 0), 'Focus']}
                      contentStyle={tooltipStyle}
                    />
                    <Bar dataKey="totalMinutes" radius={[0, 4, 4, 0]} barSize={18}>
                      {tagBreakdown.slice(0, 6).map((item) => (
                        <Cell key={item.tag} fill={item.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-500 dark:text-slate-400">
                      <th className="py-2 font-medium">Tag</th>
                      <th className="py-2 text-right font-medium">Sessions</th>
                      <th className="py-2 text-right font-medium">Time</th>
                      <th className="py-2 text-right font-medium">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {tagBreakdown.map((item) => (
                      <tr key={item.tag}>
                        <td className="py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: item.color }}
                              aria-hidden="true"
                            />
                            <span>{item.tag}</span>
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {item.sessionCount}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                          {formatMinutes(item.totalMinutes)}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {item.sharePercent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* 28-Day Consistency Rhythm Grid */}
        <section
          aria-label="28-day consistency grid"
          className="lg:col-span-5 bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              28-Day Rhythm
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Daily progress relative to your {formatMinutes(dailyGoalMinutes)} goal
            </p>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {consistencyGrid.map((cell) => (
              <div
                key={cell.dateKey}
                title={`${cell.shortLabel}: ${formatMinutes(cell.totalMinutes)} (${cell.sessionCount} sessions)`}
                className={`aspect-square rounded-md border flex flex-col items-center justify-center p-1 transition-colors ${
                  INTENSITY_CLASSES[cell.intensity]
                }`}
              >
                <span
                  className={`font-mono tabular-nums text-[10px] leading-none ${
                    cell.intensity === 4
                      ? 'text-white dark:text-slate-950 font-semibold'
                      : cell.intensity >= 3
                      ? 'text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {cell.dateKey.slice(8)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span>Less</span>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  className={`w-3.5 h-3.5 rounded-xs border ${INTENSITY_CLASSES[lvl]}`}
                />
              ))}
            </div>
            <span>Goal met</span>
          </div>
        </section>
      </div>
    </div>
  );
};
