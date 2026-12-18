import React, { useMemo } from 'react';
import { ArrowRight, CalendarDays, Clock, ListTodo, Play } from 'lucide-react';
import type { GoogleTasksState } from '../hooks/useGoogleTasks';
import type { FormattedAuthError } from '../utils/authErrors';
import { formatDateKey } from '../utils/focusEngine';
import {
  buildWeekDays,
  formatHoursTotal,
  formatTaskDuration,
  groupTasksByWeek,
  PRIORITY_META,
} from '../utils/taskPlanner';

interface GoogleTasksPanelProps {
  accessToken: string | null;
  tasksState: GoogleTasksState;
  signingIn?: boolean;
  authErrorDetails?: FormattedAuthError | null;
  onConnectGoogle: () => Promise<void>;
  onOpenTasksTab: () => void;
  onPickTaskForFocus: (title: string) => void;
}

export const GoogleTasksPanel: React.FC<GoogleTasksPanelProps> = ({
  accessToken,
  tasksState,
  signingIn = false,
  authErrorDetails = null,
  onConnectGoogle,
  onOpenTasksTab,
  onPickTaskForFocus,
}) => {
  const { tasks, metaOverrides, loading, error } = tasksState;

  const summary = useMemo(() => {
    const now = new Date();
    const todayKey = formatDateKey(now);
    const weekDays = buildWeekDays(now, 0);
    return groupTasksByWeek(tasks, weekDays, metaOverrides, todayKey, true);
  }, [tasks, metaOverrides]);

  return (
    <section
      aria-label="Google Tasks summary"
      className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ListTodo
            className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Google Tasks
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {accessToken
                ? `${summary.todayActiveCount} due today · ${formatHoursTotal(
                    summary.todayActiveMinutes
                  )} planned`
                : 'Weekly board moved to the dedicated Tasks tab'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenTasksTab}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap shrink-0"
        >
          <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Open weekly tab</span>
          <ArrowRight className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>

      {!accessToken ? (
        <div className="py-5 px-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center text-center gap-3.5">
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-sm leading-relaxed">
            Connect Google Tasks to view your tasks by day of the week, track daily hours, sort by
            priority, mark items done, and move them across days.
          </p>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void onConnectGoogle()}
            className="inline-flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-xs transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-wait"
          >
            <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>
          {authErrorDetails && (
            <p className="text-[11px] text-red-600 dark:text-red-400 max-w-sm">
              {authErrorDetails.message}
            </p>
          )}
        </div>
      ) : loading && tasks.length === 0 ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading Google Tasks summary">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
              <p className="text-[10px] text-slate-500 dark:text-slate-400">Today</p>
              <p className="text-sm font-mono font-semibold tabular-nums text-teal-600 dark:text-teal-400">
                {formatHoursTotal(summary.todayActiveMinutes)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
              <p className="text-[10px] text-slate-500 dark:text-slate-400">This week</p>
              <p className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatHoursTotal(summary.weekActiveMinutes)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
              <p className="text-[10px] text-slate-500 dark:text-slate-400">Overdue</p>
              <p
                className={`text-sm font-mono font-semibold tabular-nums ${
                  summary.overdue.length > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {summary.overdue.length}
              </p>
            </div>
          </div>

          {summary.todayTopTasks.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {summary.todayTopTasks.map((task) => {
                const pMeta = PRIORITY_META[task.priority];
                return (
                  <li key={task.metaKey} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${pMeta.dotClass}`}
                        title={pMeta.label}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                        {task.title}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                        <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                        {formatTaskDuration(task.estimatedMinutes)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPickTaskForFocus(task.title)}
                      aria-label={`Focus on ${task.title}`}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors shrink-0"
                    >
                      <Play className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>Focus</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
              No Google Tasks scheduled for today. Open the weekly tab to review or move tasks.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
