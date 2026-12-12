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
}

const INTENSITY_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-slate-100 border-slate-200/70',
  1: 'bg-teal-100 border-teal-200/80',
  2: 'bg-teal-300 border-teal-400/70',
  3: 'bg-teal-500 border-teal-600/70',
  4: 'bg-slate-900 border-slate-900',
};

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  sessions,
  tags,
  dailyGoalMinutes,
  currentStreak,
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

  return (
    <div className="space-y-8">
      {/* Page Header & Range Control */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Daily Analytics
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Track daily focus volume, tag allocation, and 28-day consistency.
          </p>
        </div>

        <div
          role="group"
          aria-label="Analytics date range"
          className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto"
        >
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                rangeDays === days
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {days} Days
            </button>
          ))}
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs text-slate-500">Total focus ({rangeDays}d)</span>
          <span
            data-testid="kpi-total-focus"
            className="mt-2 block font-mono tabular-nums text-2xl font-semibold text-slate-900"
          >
            {formatMinutes(totalRangeMinutes)}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs text-slate-500">Daily average</span>
          <span className="mt-2 block font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {formatMinutes(dailyAverageMinutes)}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs text-slate-500">Active streak</span>
          <span className="mt-2 block font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {currentStreak}d
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="block text-xs text-slate-500">Completion rate</span>
          <span className="mt-2 block font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {completionRate}%
          </span>
        </div>
      </div>

      {/* Primary Daily Focus Chart */}
      <section
        aria-label="Daily focus chart"
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Daily Focus Time</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Minutes logged per day · Goal {formatMinutes(dailyGoalMinutes)}/day
            </p>
          </div>

          <div
            role="group"
            aria-label="Chart breakdown mode"
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setChartMode('byTag')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                chartMode === 'byTag'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Tag
            </button>
            <button
              type="button"
              onClick={() => setChartMode('total')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                chartMode === 'total'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Total
            </button>
          </div>
        </div>

        <div className="h-72 w-full" data-testid="daily-chart-container">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
              <XAxis
                dataKey="label"
                tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
                interval={rangeDays === 30 ? 3 : 0}
              />
              <YAxis
                tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}m`}
              />
              <ReferenceLine
                y={dailyGoalMinutes}
                stroke="#94A3B8"
                strokeDasharray="4 4"
                label={{
                  value: `Goal ${formatMinutes(dailyGoalMinutes)}`,
                  position: 'insideTopRight',
                  fill: '#64748B',
                  fontSize: 11,
                  fontFamily: 'IBM Plex Mono',
                }}
              />
              <Tooltip
                cursor={{ fill: '#F8FAFC' }}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
                }}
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
                  fill="#0F172A"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={rangeDays === 7 ? 42 : 24}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Clean inline legend */}
        {chartMode === 'byTag' && activeStackTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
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
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">Time by Tag</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Share of focused minutes across your logged tags ({rangeDays}d)
            </p>
          </div>

          {tagBreakdown.length === 0 ? (
            <p className="py-8 text-sm text-slate-500 text-center">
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
                      tick={{ fill: '#334155', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#F8FAFC' }}
                      formatter={(val: unknown) => [formatMinutes(Number(val) || 0), 'Focus']}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="totalMinutes" radius={[0, 4, 4, 0]} barSize={18}>
                      {tagBreakdown.slice(0, 6).map((item) => (
                        <Cell key={item.tag} fill={item.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto border-t border-slate-100 pt-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-500">
                      <th className="py-2 font-medium">Tag</th>
                      <th className="py-2 text-right font-medium">Sessions</th>
                      <th className="py-2 text-right font-medium">Time</th>
                      <th className="py-2 text-right font-medium">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tagBreakdown.map((item) => (
                      <tr key={item.tag}>
                        <td className="py-2.5 font-medium text-slate-900">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: item.color }}
                              aria-hidden="true"
                            />
                            <span>{item.tag}</span>
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-600">
                          {item.sessionCount}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatMinutes(item.totalMinutes)}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-500">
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
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">28-Day Rhythm</h2>
            <p className="text-xs text-slate-500 mt-0.5">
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
                    cell.intensity >= 3 ? 'text-white' : 'text-slate-600'
                  }`}
                >
                  {cell.dateKey.slice(8)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-100">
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
