import React, { useMemo, useState } from 'react';
import type { CelestialSkinId, FocusSession, FocusTag } from '../types/focus';
import {
  CELESTIAL_CATALOG,
  COLLECTIBLE_CELESTIALS,
  formatDateKey,
  formatMinutes,
  formatShortDate,
  formatTimeOfDay,
  formatWeekdayShort,
  getAstralRank,
  getCelestialCounts,
  getLastNDaysKeys,
} from '../utils/focusEngine';
import { CelestialSwatch, SkyIllustration } from './SkyIllustration';

interface SanctuaryViewProps {
  sessions: FocusSession[];
  tags: FocusTag[];
  currentStreak: number;
  longestStreak: number;
  skinId: CelestialSkinId;
}

export const SanctuaryView: React.FC<SanctuaryViewProps> = ({
  sessions,
  tags,
  currentStreak,
  longestStreak,
  skinId,
}) => {
  const [rangeDays, setRangeDays] = useState<7 | 14>(7);
  const todayKey = formatDateKey(new Date());
  const dayKeys = useMemo(() => getLastNDaysKeys(rangeDays, new Date()), [rangeDays]);

  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const sessionsByDay = useMemo(() => {
    const map = new Map<string, FocusSession[]>();
    for (const s of sessions) {
      const list = map.get(s.dateKey) || [];
      list.push(s);
      map.set(s.dateKey, list);
    }
    return map;
  }, [sessions]);

  const activeDateKey = dayKeys.includes(selectedDateKey) ? selectedDateKey : todayKey;
  const activeDaySessions = sessionsByDay.get(activeDateKey) || [];

  const totalCompletedMinutes = useMemo(
    () =>
      sessions
        .filter((s) => s.status === 'completed')
        .reduce((sum, s) => sum + s.durationMinutes, 0),
    [sessions]
  );

  const totalObjects = useMemo(
    () => sessions.filter((s) => s.status === 'completed').length,
    [sessions]
  );

  const astralRank = useMemo(
    () => getAstralRank(totalCompletedMinutes),
    [totalCompletedMinutes]
  );

  const celestialCounts = useMemo(() => getCelestialCounts(sessions), [sessions]);

  const tagColorLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tags) map.set(t.name.toLowerCase(), t.color);
    return map;
  }, [tags]);

  return (
    <div className="space-y-8">
      {/* Header + Range Switch */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Celestial Sanctuary
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Every focus session lights up a star, sun, planet, nebula, wormhole, pulsar, galaxy, or hypernova in your sky.
          </p>
        </div>

        <div
          role="group"
          aria-label="Sanctuary sky range"
          className="inline-flex items-center p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg self-start md:self-auto"
        >
          <button
            type="button"
            onClick={() => setRangeDays(7)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              rangeDays === 7
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            7-Day Atlas
          </button>
          <button
            type="button"
            onClick={() => setRangeDays(14)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              rangeDays === 14
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            14-Day Cosmos
          </button>
        </div>
      </div>

      {/* Multi-Day Night Sky Atlas */}
      <section
        aria-label="Daily night sky atlas"
        className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-6"
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {dayKeys.map((key) => {
            const daySessions = sessionsByDay.get(key) || [];
            const completedCount = daySessions.filter((s) => s.status === 'completed').length;
            const completedMins = daySessions
              .filter((s) => s.status === 'completed')
              .reduce((sum, s) => sum + s.durationMinutes, 0);
            const isSelected = key === activeDateKey;
            const isToday = key === todayKey;

            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelectedDateKey(key);
                  setSelectedSessionId(null);
                }}
                aria-pressed={isSelected}
                aria-label={`Inspect sky for ${formatShortDate(key)}, ${formatMinutes(
                  completedMins
                )} focused`}
                className={`group flex flex-col items-center justify-between rounded-lg border p-2.5 text-left transition-colors ${
                  isSelected
                    ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-900 dark:border-teal-400'
                    : 'bg-white dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="w-full flex items-center justify-between text-xs pb-2">
                  <span
                    className={
                      isSelected
                        ? 'font-semibold text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }
                  >
                    {isToday ? 'Today' : formatWeekdayShort(key)}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                    {formatShortDate(key)}
                  </span>
                </div>

                <div className="w-full h-32 rounded-md overflow-hidden">
                  <SkyIllustration sessions={daySessions} compact skinId={skinId} />
                </div>

                <div className="w-full pt-2 mt-1 flex items-center justify-between text-xs">
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {completedMins > 0 ? formatMinutes(completedMins) : 'Clear'}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    {completedCount}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Day Observatory + Astral Compendium */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Selected Day Sky Detail */}
        <section
          aria-label="Selected day details"
          className="lg:col-span-7 bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-start gap-6"
        >
          <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {activeDateKey === todayKey
                  ? `Today · ${formatShortDate(activeDateKey)}`
                  : `${formatWeekdayShort(activeDateKey)} · ${formatShortDate(activeDateKey)}`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeDaySessions.filter((s) => s.status === 'completed').length} celestial objects illuminated
              </p>
            </div>
            <span className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white">
              {formatMinutes(
                activeDaySessions
                  .filter((s) => s.status === 'completed')
                  .reduce((sum, s) => sum + s.durationMinutes, 0)
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
            <div className="sm:col-span-6 h-60 rounded-lg overflow-hidden border border-slate-200/80 dark:border-slate-800">
              <SkyIllustration
                sessions={activeDaySessions}
                selectedSessionId={selectedSessionId}
                onSelectSession={(s) => setSelectedSessionId(s.id)}
                skinId={skinId}
              />
            </div>

            <div className="sm:col-span-6 space-y-3">
              {activeDaySessions.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No focus blocks recorded on this night. Complete a session to add stars or planets.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {activeDaySessions.map((session) => {
                    const isPicked = selectedSessionId === session.id;
                    return (
                      <li
                        key={session.id}
                        onClick={() => setSelectedSessionId(session.id)}
                        className={`py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 cursor-pointer rounded-md transition-colors ${
                          isPicked ? 'bg-slate-50 dark:bg-slate-800/70 px-2 -mx-2' : ''
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {session.taskTitle}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <CelestialSwatch type={session.celestialType} size={16} skinId={skinId} />
                            <span>{CELESTIAL_CATALOG[session.celestialType].name}</span>
                            <span aria-hidden="true">·</span>
                            {session.tags.map((t, i) => (
                              <React.Fragment key={t}>
                                {i > 0 && <span aria-hidden="true">/</span>}
                                <span
                                  style={{
                                    color: tagColorLookup.get(t.toLowerCase()) || '#64748B',
                                  }}
                                  className="font-medium"
                                >
                                  {t}
                                </span>
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="block font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-slate-100">
                            {formatMinutes(session.durationMinutes)}
                          </span>
                          <span className="block font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                            {formatTimeOfDay(session.startedAtMs)}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Astral Rank & Celestial Compendium */}
        <section
          aria-label="Astral rank and celestial compendium"
          className="lg:col-span-5 bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6"
        >
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Rank {astralRank.level} · {astralRank.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatMinutes(totalCompletedMinutes)} total focus
                  <span aria-hidden="true"> · </span>
                  {totalObjects} sky objects
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                {astralRank.nextTierMinutes
                  ? `${formatMinutes(astralRank.nextTierMinutes - totalCompletedMinutes)} to next`
                  : 'Master tier'}
              </span>
            </div>

            <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-slate-900 dark:bg-teal-400 rounded-full transition-all duration-300"
                style={{ width: `${astralRank.progressPercent}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <span className="block text-xs text-slate-500 dark:text-slate-400">Current streak</span>
                <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                  {currentStreak} {currentStreak === 1 ? 'day' : 'days'}
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-500 dark:text-slate-400">Longest streak</span>
                <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                  {longestStreak} {longestStreak === 1 ? 'day' : 'days'}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Celestial Compendium ({COLLECTIBLE_CELESTIALS.length})
            </h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
              {COLLECTIBLE_CELESTIALS.map((celestialType) => {
                const meta = CELESTIAL_CATALOG[celestialType];
                const count = celestialCounts[celestialType] || 0;
                return (
                  <li
                    key={celestialType}
                    className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${
                      count > 0
                        ? 'border-slate-200/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50'
                        : 'border-slate-100 dark:border-slate-800/70 opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CelestialSwatch type={celestialType} size={24} skinId={skinId} />
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-medium truncate ${
                            count > 0
                              ? 'text-slate-900 dark:text-slate-100'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {meta.name}
                        </p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                          {meta.subtitle}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0">
                      {count}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
};
