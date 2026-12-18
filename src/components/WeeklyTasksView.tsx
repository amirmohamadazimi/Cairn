import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  ExternalLink,
  Flag,
  GripVertical,
  Inbox,
  ListTodo,
  MoveRight,
  Play,
  RefreshCw,
  X,
} from 'lucide-react';
import type { GoogleTasksState } from '../hooks/useGoogleTasks';
import type { EnrichedGoogleTask, TaskPriority } from '../types/focus';
import type { FormattedAuthError } from '../utils/authErrors';
import { formatDateKey } from '../utils/focusEngine';
import {
  buildWeekDays,
  DURATION_QUICK_OPTIONS,
  formatHoursTotal,
  formatTaskDuration,
  formatWeekRangeLabel,
  groupTasksByWeek,
  PRIORITY_META,
} from '../utils/taskPlanner';

interface WeeklyTasksViewProps {
  accessToken: string | null;
  tasksState: GoogleTasksState;
  signingIn: boolean;
  authErrorDetails: FormattedAuthError | null;
  onConnectGoogle: () => Promise<void>;
  onTryRedirectSignIn: () => Promise<void>;
  onStartFocusWithTask: (title: string) => void;
  onNotify: (message: string) => void;
}

type PendingAction =
  | { kind: 'toggleStatus'; task: EnrichedGoogleTask }
  | {
      kind: 'move';
      task: EnrichedGoogleTask;
      targetDateKey: string | null;
      targetLabel: string;
    };

const PRIORITIES: readonly TaskPriority[] = ['high', 'medium', 'low'];

function formatShortDateLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export const WeeklyTasksView: React.FC<WeeklyTasksViewProps> = ({
  accessToken,
  tasksState,
  signingIn,
  authErrorDetails,
  onConnectGoogle,
  onTryRedirectSignIn,
  onStartFocusWithTask,
  onNotify,
}) => {
  const {
    taskLists,
    selectedListId,
    setSelectedListId,
    tasks,
    metaOverrides,
    loading,
    mutatingTaskId,
    error,
    needsReconnect,
    refresh,
    setTaskPriority,
    setTaskEstimate,
    toggleTaskStatus,
    moveTaskToDate,
  } = tasksState;

  const [weekOffset, setWeekOffset] = useState(0);
  const [showCompleted, setShowCompleted] = useState(true);
  const [draggedTask, setDraggedTask] = useState<EnrichedGoogleTask | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [openDurationTaskKey, setOpenDurationTaskKey] = useState<string | null>(null);
  const [customMinutesInput, setCustomMinutesInput] = useState<string>('');
  const [openMoveTaskKey, setOpenMoveTaskKey] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const todayDate = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => formatDateKey(todayDate), [todayDate]);
  const weekDays = useMemo(() => buildWeekDays(todayDate, weekOffset), [todayDate, weekOffset]);
  const weekRangeLabel = useMemo(() => formatWeekRangeLabel(weekDays), [weekDays]);

  const listNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const list of taskLists) {
      map.set(list.id, list.title);
    }
    return map;
  }, [taskLists]);

  const board = useMemo(
    () => groupTasksByWeek(tasks, weekDays, metaOverrides, todayKey, showCompleted),
    [tasks, weekDays, metaOverrides, todayKey, showCompleted]
  );

  const requestToggleStatus = (task: EnrichedGoogleTask) => {
    setActionError(null);
    setPendingAction({ kind: 'toggleStatus', task });
  };

  const requestMoveTask = (task: EnrichedGoogleTask, targetDateKey: string | null) => {
    if (task.dateKey === targetDateKey) return;
    setOpenMoveTaskKey(null);
    setActionError(null);
    setPendingAction({
      kind: 'move',
      task,
      targetDateKey,
      targetLabel: targetDateKey ? formatShortDateLabel(targetDateKey) : 'Unscheduled backlog',
    });
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    setConfirming(true);
    setActionError(null);

    try {
      if (pendingAction.kind === 'toggleStatus') {
        const res = await toggleTaskStatus(pendingAction.task);
        if (res.ok) {
          onNotify(
            pendingAction.task.status === 'completed'
              ? `Reopened "${pendingAction.task.title}"`
              : `Marked "${pendingAction.task.title}" as done`
          );
          setPendingAction(null);
        } else {
          setActionError(res.error);
        }
      } else {
        const res = await moveTaskToDate(pendingAction.task, pendingAction.targetDateKey);
        if (res.ok) {
          onNotify(`Moved "${pendingAction.task.title}" to ${pendingAction.targetLabel}`);
          setPendingAction(null);
        } else {
          setActionError(res.error);
        }
      }
    } finally {
      setConfirming(false);
    }
  };

  const renderTaskCard = (task: EnrichedGoogleTask, compact = false) => {
    const done = task.status === 'completed';
    const isMutating = mutatingTaskId === task.id;
    const pMeta = PRIORITY_META[task.priority];
    const listName = listNameMap.get(task.listId);
    const showDurationEditor = openDurationTaskKey === task.metaKey;
    const showMoveMenu = openMoveTaskKey === task.metaKey;

    const cyclePriority = () => {
      const idx = PRIORITIES.indexOf(task.priority);
      const next = PRIORITIES[(idx + 1) % PRIORITIES.length];
      setTaskPriority(task.listId, task.id, next);
    };

    return (
      <article
        key={task.metaKey}
        draggable={!isMutating}
        onDragStart={(e) => {
          setDraggedTask(task);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', task.metaKey);
        }}
        onDragEnd={() => {
          setDraggedTask(null);
          setDragOverTarget(null);
        }}
        className={`group rounded-lg border border-slate-200 dark:border-slate-700/80 border-l-[3px] ${
          pMeta.borderClass
        } bg-white dark:bg-[#0B1221] p-2.5 shadow-xs transition-all ${
          done ? 'opacity-65' : 'hover:border-slate-300 dark:hover:border-slate-600'
        } ${draggedTask?.metaKey === task.metaKey ? 'opacity-40 scale-[0.98]' : ''}`}
      >
        <div className="flex items-start gap-2">
          <span
            title="Drag to move to another day"
            aria-hidden="true"
            className="mt-0.5 text-slate-300 dark:text-slate-600 group-hover:text-slate-400 cursor-grab active:cursor-grabbing shrink-0 hidden sm:block"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </span>

          <button
            type="button"
            disabled={isMutating}
            onClick={() => requestToggleStatus(task)}
            aria-label={
              done
                ? `Reopen Google Task ${task.title}`
                : `Mark Google Task ${task.title} as done`
            }
            title={done ? 'Mark as not done' : 'Mark as done'}
            className="mt-0.5 shrink-0 text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition-colors disabled:opacity-40"
          >
            {done ? (
              <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            ) : (
              <Circle className="w-4 h-4" />
            )}
          </button>

          <div className="min-w-0 flex-1 space-y-1.5">
            <p
              className={`text-xs leading-snug break-words ${
                done
                  ? 'line-through text-slate-400 dark:text-slate-500'
                  : 'font-medium text-slate-900 dark:text-slate-100'
              }`}
            >
              {task.title}
            </p>

            {!compact && task.notes && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                {task.notes}
              </p>
            )}

            {/* Metadata row: Priority, Duration estimate, List name */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={cyclePriority}
                title="Click to cycle priority (High → Medium → Low)"
                aria-label={`Priority ${pMeta.shortLabel} for ${task.title}. Click to change.`}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border transition-colors ${pMeta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${pMeta.dotClass}`} aria-hidden="true" />
                <span>{pMeta.shortLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (showDurationEditor) {
                    setOpenDurationTaskKey(null);
                  } else {
                    setOpenMoveTaskKey(null);
                    setCustomMinutesInput(String(task.estimatedMinutes));
                    setOpenDurationTaskKey(task.metaKey);
                  }
                }}
                aria-label={`Estimated time ${formatTaskDuration(
                  task.estimatedMinutes
                )} for ${task.title}. Click to edit.`}
                title={
                  task.isEstimatedDefault
                    ? 'Default 30m estimate — click to adjust'
                    : 'Click to adjust estimated duration'
                }
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded border transition-colors ${
                  task.isEstimatedDefault
                    ? 'border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-teal-400'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-teal-400'
                }`}
              >
                <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                <span>
                  {task.isEstimatedDefault ? '~' : ''}
                  {formatTaskDuration(task.estimatedMinutes)}
                </span>
              </button>

              {selectedListId === 'all' && listName && taskLists.length > 1 && (
                <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate max-w-[110px]">
                  {listName}
                </span>
              )}
            </div>

            {/* Inline Duration Editor */}
            {showDurationEditor && (
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex flex-wrap gap-1">
                  {DURATION_QUICK_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        setTaskEstimate(task.listId, task.id, mins);
                        setOpenDurationTaskKey(null);
                      }}
                      className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors ${
                        task.estimatedMinutes === mins && !task.isEstimatedDefault
                          ? 'bg-teal-600 text-white border-teal-600'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-teal-400'
                      }`}
                    >
                      {formatTaskDuration(mins)}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = Number(customMinutesInput);
                    if (Number.isFinite(parsed) && parsed > 0) {
                      setTaskEstimate(task.listId, task.id, parsed);
                      setOpenDurationTaskKey(null);
                    }
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="number"
                    min={5}
                    max={720}
                    step={5}
                    value={customMinutesInput}
                    onChange={(e) => setCustomMinutesInput(e.target.value)}
                    aria-label="Custom minutes"
                    className="w-16 px-1.5 py-0.5 text-[11px] font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                  />
                  <span className="text-[10px] text-slate-500">min</span>
                  <button
                    type="submit"
                    className="ml-auto px-2 py-0.5 text-[10px] font-medium text-white bg-slate-900 dark:bg-teal-600 rounded hover:bg-slate-800 dark:hover:bg-teal-500"
                  >
                    Save
                  </button>
                </form>
              </div>
            )}

            {/* Quick action row: Move + Focus */}
            <div className="flex items-center gap-1.5 pt-0.5 relative">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => {
                  if (showMoveMenu) {
                    setOpenMoveTaskKey(null);
                  } else {
                    setOpenDurationTaskKey(null);
                    setOpenMoveTaskKey(task.metaKey);
                  }
                }}
                aria-label={`Move Google Task ${task.title} to another day`}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                <MoveRight className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Move</span>
              </button>

              {!done && (
                <button
                  type="button"
                  onClick={() => onStartFocusWithTask(task.title)}
                  aria-label={`Start focus timer for ${task.title}`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/70 rounded hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                >
                  <Play className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Focus</span>
                </button>
              )}
            </div>

            {/* Inline Move Menu */}
            {showMoveMenu && (
              <div
                role="menu"
                aria-label={`Move ${task.title} to day`}
                className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-1"
              >
                {weekDays.map((d) => {
                  const isCurrent = task.dateKey === d.dateKey;
                  return (
                    <button
                      key={d.dateKey}
                      type="button"
                      disabled={isCurrent}
                      onClick={() => requestMoveTask(task, d.dateKey)}
                      className={`px-2 py-1 text-[10px] font-medium rounded text-left transition-colors ${
                        isCurrent
                          ? 'bg-teal-600/20 text-teal-700 dark:text-teal-300 cursor-default'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:text-teal-700 dark:hover:text-teal-300'
                      }`}
                    >
                      {d.shortDay} {d.dayNumber}
                      {d.isToday ? ' · Today' : ''}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={task.dateKey === null}
                  onClick={() => requestMoveTask(task, null)}
                  className={`col-span-2 px-2 py-1 text-[10px] font-medium rounded text-left transition-colors ${
                    task.dateKey === null
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-default'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  Unscheduled backlog
                </button>
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  // Signed-out / reconnect landing state (NEVER show fake/seeded Google Tasks)
  if (!accessToken) {
    return (
      <section aria-label="Weekly Google Tasks" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Weekly Tasks
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Plan your Google Tasks across the week by priority and daily hours.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 p-8 sm:p-12 flex flex-col items-center text-center gap-5">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800/80 flex items-center justify-center text-teal-600 dark:text-teal-300">
            <CalendarDays className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="max-w-md space-y-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Connect Google Tasks
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Sign in with Google to see your real tasks organized Monday through Sunday, track
              total estimated hours each day, sort by priority, mark tasks done, and move them
              across days.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-xl text-left pt-1">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Flag className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
                <span>Priority order</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                High, medium, and low priority automatically grouped each day.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Clock className="w-3.5 h-3.5 text-teal-500" aria-hidden="true" />
                <span>Daily hour totals</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                See total planned hours per day and click any chip to adjust time.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
                <span>Done &amp; reschedule</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Check off tasks or drag them onto another day with confirmation.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void onConnectGoogle()}
            className="inline-flex items-center gap-2.5 px-5 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-xs transition-colors whitespace-nowrap disabled:opacity-60 disabled:cursor-wait"
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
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
            <div className="w-full max-w-md text-left p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-700 dark:text-red-300 space-y-2">
              <p>{authErrorDetails.message}</p>
              {(authErrorDetails.showOpenInNewTab || authErrorDetails.canTryRedirect) && (
                <div className="flex flex-wrap items-center gap-2">
                  {authErrorDetails.showOpenInNewTab && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-800 dark:text-red-200 bg-white dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-md hover:bg-red-50 transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      <span>Open in new tab</span>
                    </a>
                  )}
                  {authErrorDetails.canTryRedirect && (
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => void onTryRedirectSignIn()}
                      className="px-2.5 py-1 text-[11px] font-medium text-red-800 dark:text-red-200 bg-white dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-md hover:bg-red-50 transition-colors"
                    >
                      Use redirect sign-in
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Weekly Google Tasks" className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <ListTodo className="w-5 h-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Weekly Tasks
            </h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Drag tasks between days or click Move. Changes update your real Google Tasks after
            confirmation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Week navigation */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1629] overflow-hidden">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 1)}
              aria-label="Previous week"
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {weekRangeLabel}
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              aria-label="Next week"
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {weekOffset !== 0 && (
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="px-3 py-2 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap"
            >
              Today
            </button>
          )}

          {/* List filter */}
          {taskLists.length > 0 && (
            <select
              aria-label="Filter by Google Tasks list"
              value={selectedListId}
              onChange={(e) => setSelectedListId(e.target.value)}
              className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-500"
            >
              {taskLists.length > 1 && <option value="all">All lists ({taskLists.length})</option>}
              {taskLists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.title}
                </option>
              ))}
            </select>
          )}

          {/* Completed toggle */}
          <button
            type="button"
            aria-pressed={showCompleted}
            onClick={() => setShowCompleted((prev) => !prev)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              showCompleted
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-200 dark:text-slate-950 dark:border-slate-200'
                : 'bg-white dark:bg-[#0E1629] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {showCompleted ? 'Showing done' : 'Show done'}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void refresh()}
            aria-label="Refresh Google Tasks"
            className="p-2 text-slate-600 dark:text-slate-300 bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            This week remaining
          </p>
          <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {formatHoursTotal(board.weekActiveMinutes)}
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Today&apos;s load</p>
          <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-teal-600 dark:text-teal-400">
            {formatHoursTotal(board.todayActiveMinutes)}
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Open this week</p>
          <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {board.weekActiveCount}
            <span className="text-xs font-normal text-slate-400 ml-1.5">
              / {board.weekActiveCount + board.weekCompletedCount}
            </span>
          </p>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Overdue / unscheduled
          </p>
          <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            <span className={board.overdue.length > 0 ? 'text-rose-600 dark:text-rose-400' : ''}>
              {board.overdue.length}
            </span>
            <span className="text-xs font-normal text-slate-400 mx-1">/</span>
            <span>{board.unscheduled.length}</span>
          </p>
        </div>
      </div>

      {/* API Error Banner */}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <div className="flex items-center gap-2">
            {needsReconnect && (
              <button
                type="button"
                onClick={() => void onConnectGoogle()}
                className="px-3 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors"
              >
                Reconnect Google
              </button>
            )}
            <button
              type="button"
              onClick={() => void refresh()}
              className="px-3 py-1 text-xs font-medium text-red-700 dark:text-red-200 bg-white dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-md"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Priority legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-slate-600 dark:text-slate-300">Sorted by priority:</span>
          {PRIORITIES.map((p) => (
            <span key={p} className="inline-flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${PRIORITY_META[p].dotClass}`} aria-hidden="true" />
              <span>{PRIORITY_META[p].shortLabel}</span>
            </span>
          ))}
        </div>
        <span>Click any priority badge to change it, or click a duration (~30m default) to set hours.</span>
      </div>

      {/* Loading skeleton */}
      {loading && tasks.length === 0 ? (
        <div
          aria-busy="true"
          aria-label="Loading weekly Google Tasks"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3"
        >
          {weekDays.map((d) => (
            <div
              key={d.dateKey}
              className="h-56 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse border border-slate-200/70 dark:border-slate-800"
            />
          ))}
        </div>
      ) : (
        <>
          {/* 7-Day Weekly Planner Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 items-stretch">
            {board.days.map(({ day, tasks: dayTasks, activeMinutes, totalMinutes, activeCount }) => {
              const isDropTarget = dragOverTarget === day.dateKey;
              return (
                <div
                  key={day.dateKey}
                  data-testid={`day-column-${day.dateKey}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverTarget !== day.dateKey) {
                      setDragOverTarget(day.dateKey);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverTarget === day.dateKey) {
                      setDragOverTarget(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverTarget(null);
                    if (draggedTask) {
                      requestMoveTask(draggedTask, day.dateKey);
                    }
                  }}
                  className={`rounded-xl border flex flex-col min-h-[260px] transition-colors ${
                    isDropTarget
                      ? 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-500 ring-2 ring-teal-500/30'
                      : day.isToday
                      ? 'bg-white dark:bg-[#0E1629] border-teal-500/60 dark:border-teal-500/50'
                      : day.isWeekend
                      ? 'bg-slate-50/70 dark:bg-[#0A1020] border-slate-200/80 dark:border-slate-800/80'
                      : 'bg-white dark:bg-[#0E1629] border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {/* Day Header + Daily Total Hours */}
                  <div
                    className={`px-3 py-2.5 border-b ${
                      day.isToday
                        ? 'border-teal-200/70 dark:border-teal-800/60 bg-teal-50/50 dark:bg-teal-950/20 rounded-t-xl'
                        : 'border-slate-100 dark:border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span
                          className={`text-xs font-semibold uppercase tracking-wide ${
                            day.isToday
                              ? 'text-teal-700 dark:text-teal-300'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {day.shortDay}
                        </span>
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            day.isToday
                              ? 'text-teal-700 dark:text-teal-300 font-semibold'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {day.dayNumber}
                        </span>
                      </div>
                      {day.isToday && (
                        <span className="text-[9px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                          Today
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                          activeMinutes > 0
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                        title={
                          totalMinutes !== activeMinutes
                            ? `${formatHoursTotal(activeMinutes)} remaining · ${formatHoursTotal(totalMinutes)} total including done`
                            : `${formatHoursTotal(activeMinutes)} planned`
                        }
                      >
                        <Clock className="w-3 h-3 text-teal-500 shrink-0" aria-hidden="true" />
                        <span>{formatHoursTotal(activeMinutes)}</span>
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                        {activeCount} open
                      </span>
                    </div>
                  </div>

                  {/* Day Tasks Stack */}
                  <div className="p-2 flex-1 space-y-2 overflow-y-auto">
                    {dayTasks.length === 0 ? (
                      <div className="h-full min-h-[120px] flex items-center justify-center text-center px-2">
                        <p className="text-[11px] text-slate-400 dark:text-slate-600">
                          {isDropTarget ? 'Drop to move here' : 'No tasks'}
                        </p>
                      </div>
                    ) : (
                      dayTasks.map((task) => renderTaskCard(task, true))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Secondary Lanes: Overdue + Unscheduled Backlog */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Overdue */}
            <div className="rounded-xl bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Overdue
                  </h2>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {board.overdue.length} ·{' '}
                  {formatHoursTotal(
                    board.overdue.reduce((sum, t) => sum + t.estimatedMinutes, 0)
                  )}
                </span>
              </div>
              <div className="p-3 space-y-2 max-h-80 overflow-y-auto">
                {board.overdue.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                    No overdue Google Tasks. You&apos;re all caught up.
                  </p>
                ) : (
                  board.overdue.map((task) => renderTaskCard(task))
                )}
              </div>
            </div>

            {/* Unscheduled Backlog */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverTarget !== 'unscheduled') {
                  setDragOverTarget('unscheduled');
                }
              }}
              onDragLeave={() => {
                if (dragOverTarget === 'unscheduled') {
                  setDragOverTarget(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverTarget(null);
                if (draggedTask) {
                  requestMoveTask(draggedTask, null);
                }
              }}
              className={`rounded-xl border overflow-hidden transition-colors ${
                dragOverTarget === 'unscheduled'
                  ? 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-500 ring-2 ring-teal-500/30'
                  : 'bg-white dark:bg-[#0E1629] border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Inbox className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Unscheduled backlog
                  </h2>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {board.unscheduled.length} ·{' '}
                  {formatHoursTotal(
                    board.unscheduled
                      .filter((t) => t.status === 'needsAction')
                      .reduce((sum, t) => sum + t.estimatedMinutes, 0)
                  )}
                </span>
              </div>
              <div className="p-3 space-y-2 max-h-80 overflow-y-auto">
                {board.unscheduled.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                    No unscheduled tasks. Drag a task here to remove its due date.
                  </p>
                ) : (
                  board.unscheduled.map((task) => renderTaskCard(task))
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Confirmation Modal for Google Tasks Mutations */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-task-change-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          onClick={() => !confirming && setPendingAction(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="confirm-task-change-title"
                  className="text-sm font-semibold text-slate-900 dark:text-white"
                >
                  {pendingAction.kind === 'toggleStatus'
                    ? pendingAction.task.status === 'completed'
                      ? 'Reopen Google Task?'
                      : 'Mark Google Task as done?'
                    : 'Move Google Task?'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {pendingAction.kind === 'toggleStatus' ? (
                    <>
                      This will update{' '}
                      <strong className="text-slate-800 dark:text-slate-100">
                        &ldquo;{pendingAction.task.title}&rdquo;
                      </strong>{' '}
                      to{' '}
                      <strong>
                        {pendingAction.task.status === 'completed' ? 'not completed' : 'completed'}
                      </strong>{' '}
                      in your Google Tasks account.
                    </>
                  ) : (
                    <>
                      This will reschedule{' '}
                      <strong className="text-slate-800 dark:text-slate-100">
                        &ldquo;{pendingAction.task.title}&rdquo;
                      </strong>{' '}
                      to{' '}
                      <strong className="text-teal-700 dark:text-teal-300">
                        {pendingAction.targetLabel}
                      </strong>{' '}
                      in your Google Tasks account.
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={confirming}
                onClick={() => setPendingAction(null)}
                aria-label="Cancel update"
                className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionError && (
              <p
                role="alert"
                className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2"
              >
                {actionError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={confirming}
                onClick={() => setPendingAction(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirming}
                onClick={() => void executePendingAction()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white dark:text-slate-950 bg-slate-900 dark:bg-teal-400 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-300 transition-colors disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{confirming ? 'Saving...' : 'Confirm'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
