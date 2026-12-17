import React from 'react';
import { CheckCircle2, Circle, ExternalLink, ListTodo, Play, RefreshCw } from 'lucide-react';
import type { GoogleTasksState } from '../hooks/useGoogleTasks';
import type { FormattedAuthError } from '../utils/authErrors';

interface GoogleTasksPanelProps {
  accessToken: string | null;
  tasksState: GoogleTasksState;
  signingIn?: boolean;
  authErrorDetails?: FormattedAuthError | null;
  onConnectGoogle: () => Promise<void>;
  onTryRedirectSignIn?: () => Promise<void>;
  onPickTaskForFocus: (title: string) => void;
}

function formatDueDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const GoogleTasksPanel: React.FC<GoogleTasksPanelProps> = ({
  accessToken,
  tasksState,
  signingIn = false,
  authErrorDetails = null,
  onConnectGoogle,
  onTryRedirectSignIn,
  onPickTaskForFocus,
}) => {
  const { taskLists, selectedListId, setSelectedListId, tasks, loading, error, refresh } =
    tasksState;

  return (
    <section
      aria-label="Google Tasks"
      className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ListTodo className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Google Tasks
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {accessToken
                ? 'Pick any task below to load it into your focus timer'
                : 'Connect your Google account to view your live task lists'}
            </p>
          </div>
        </div>

        {accessToken && (
          <div className="flex items-center gap-2">
            {taskLists.length > 1 && (
              <select
                aria-label="Select Google Tasks list"
                value={selectedListId || ''}
                onChange={(e) => setSelectedListId(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-500"
              >
                {taskLists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.title}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading}
              aria-label="Refresh Google Tasks"
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Signed-Out / Reconnect State: NEVER show fake/seeded Google Tasks */}
      {!accessToken ? (
        <div className="py-5 px-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center text-center gap-3.5">
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-sm leading-relaxed">
            Sign in with Google to view your real Google Tasks lists alongside your daily focus
            sky. Nothing is modified in your Google account.
          </p>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void onConnectGoogle()}
            className="inline-flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-xs transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-wait"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 48 48"
              aria-hidden="true"
              className="shrink-0"
            >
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
            <div className="w-full max-w-md text-left p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-[11px] text-red-700 dark:text-red-300 space-y-2">
              <p>{authErrorDetails.message}</p>
              {(authErrorDetails.showOpenInNewTab || authErrorDetails.canTryRedirect) && (
                <div className="flex flex-wrap items-center gap-2">
                  {authErrorDetails.showOpenInNewTab && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 font-medium text-red-800 dark:text-red-200 bg-white dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-md hover:bg-red-50 transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      <span>Open in new tab</span>
                    </a>
                  )}
                  {authErrorDetails.canTryRedirect && onTryRedirectSignIn && (
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => void onTryRedirectSignIn()}
                      className="px-2.5 py-1 font-medium text-red-800 dark:text-red-200 bg-white dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-md hover:bg-red-50 transition-colors"
                    >
                      Use redirect sign-in
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ) : loading && tasks.length === 0 ? (
        <div className="space-y-2.5 py-2" aria-busy="true" aria-label="Loading Google Tasks">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-center justify-between gap-3"
        >
          <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-200 bg-white dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-md whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      ) : tasks.length === 0 ? (
        <div className="py-6 text-center space-y-1">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No tasks in this Google Tasks list
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tasks you add in Google Tasks will appear here automatically.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-64 overflow-y-auto pr-1">
          {tasks.map((task) => {
            const done = task.status === 'completed';
            const dueLabel = formatDueDate(task.due);
            return (
              <li
                key={task.id}
                className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {done ? (
                    <CheckCircle2
                      className="w-4 h-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="w-4 h-4 text-slate-300 dark:text-slate-600 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`text-sm leading-snug truncate ${
                        done
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'font-medium text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {task.title}
                    </p>
                    {dueLabel && (
                      <span className="block text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 mt-0.5">
                        Due {dueLabel}
                      </span>
                    )}
                  </div>
                </div>

                {!done && (
                  <button
                    type="button"
                    onClick={() => onPickTaskForFocus(task.title)}
                    aria-label={`Focus on Google Task ${task.title}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>Focus</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
