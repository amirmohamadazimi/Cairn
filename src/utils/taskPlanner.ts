import type {
  EnrichedGoogleTask,
  GoogleTaskItem,
  TaskMetaOverride,
  TaskPriority,
  WeekDayInfo,
} from '../types/focus';
import { formatDateKey } from './focusEngine';

export const DEFAULT_TASK_MINUTES = 30;
export const MIN_TASK_MINUTES = 5;
export const MAX_TASK_MINUTES = 720;

export const DURATION_QUICK_OPTIONS = [15, 30, 45, 60, 90, 120, 180] as const;

export const PRIORITY_ORDER: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export const PRIORITY_META: Record<
  TaskPriority,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    dotClass: string;
    borderClass: string;
  }
> = {
  high: {
    label: 'High priority',
    shortLabel: 'High',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
    dotClass: 'bg-rose-500',
    borderClass: 'border-l-rose-500',
  },
  medium: {
    label: 'Medium priority',
    shortLabel: 'Medium',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    dotClass: 'bg-amber-500',
    borderClass: 'border-l-amber-500',
  },
  low: {
    label: 'Low priority',
    shortLabel: 'Low',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
    dotClass: 'bg-sky-500',
    borderClass: 'border-l-sky-400',
  },
};

export function getTaskMetaKey(listId: string, taskId: string): string {
  return `${listId}:${taskId}`;
}

/**
 * Timezone-safe YYYY-MM-DD extraction from Google Tasks RFC3339 due date string.
 * Google Tasks stores due dates as date-only midnight UTC (e.g. "2026-12-20T00:00:00.000Z").
 */
export function extractTaskDateKey(dueIso?: string): string | null {
  if (!dueIso || typeof dueIso !== 'string') return null;
  const match = dueIso.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

/**
 * Convert a local YYYY-MM-DD dateKey into the RFC3339 UTC midnight format expected by Google Tasks.
 */
export function toGoogleTaskDueIso(dateKey: string | null): string | null {
  if (!dateKey) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  return `${dateKey}T00:00:00.000Z`;
}

/**
 * Returns the local Monday of the week containing `referenceDate`, shifted by `weekOffsetWeeks`.
 */
export function getWeekStartDate(referenceDate: Date, weekOffsetWeeks = 0): Date {
  const start = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const day = start.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + diffToMonday + weekOffsetWeeks * 7);
  return start;
}

export function buildWeekDays(referenceDate: Date, weekOffsetWeeks = 0): WeekDayInfo[] {
  const start = getWeekStartDate(referenceDate, weekOffsetWeeks);
  const todayKey = formatDateKey(referenceDate);
  const days: WeekDayInfo[] = [];

  for (let i = 0; i < 7; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const dayOfWeek = d.getDay();
    days.push({
      dateKey: formatDateKey(d),
      shortDay: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dayName: d.toLocaleDateString('en-US', { weekday: 'long' }),
      dayNumber: d.getDate(),
      monthLabel: d.toLocaleDateString('en-US', { month: 'short' }),
      isToday: formatDateKey(d) === todayKey,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    });
  }

  return days;
}

export function formatWeekRangeLabel(weekDays: WeekDayInfo[]): string {
  if (weekDays.length === 0) return '';
  const first = weekDays[0];
  const last = weekDays[weekDays.length - 1];
  if (first.monthLabel === last.monthLabel) {
    return `${first.monthLabel} ${first.dayNumber} – ${last.dayNumber}`;
  }
  return `${first.monthLabel} ${first.dayNumber} – ${last.monthLabel} ${last.dayNumber}`;
}

export function clampTaskMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return DEFAULT_TASK_MINUTES;
  return Math.min(MAX_TASK_MINUTES, Math.max(MIN_TASK_MINUTES, Math.round(minutes)));
}

/**
 * Parse optional duration hints embedded in real task title or notes (e.g. "1h 30m", "2h", "45m", "1.5 hrs").
 */
export function parseDurationMinutesFromText(text: string): number | null {
  if (!text) return null;

  // Combined format: e.g. "1h 30m", "2hr 15min"
  const combo = text.match(/\b(\d+)\s*(?:h|hr|hrs|hour|hours)\s*(\d+)\s*(?:m|min|mins|minute|minutes)\b/i);
  if (combo) {
    const total = Number(combo[1]) * 60 + Number(combo[2]);
    if (total > 0) return clampTaskMinutes(total);
  }

  // Hours format: e.g. "1.5h", "2 hrs", "[3h]"
  const hoursMatch = text.match(/(?:^|[\s([{-])(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)(?:$|[\s)\]},.!?;:])/i);
  if (hoursMatch) {
    const mins = Math.round(Number(hoursMatch[1]) * 60);
    if (mins > 0) return clampTaskMinutes(mins);
  }

  // Minutes format: e.g. "45m", "30 min", "(90m)"
  const minsMatch = text.match(/(?:^|[\s([{-])(\d+)\s*(?:m|min|mins|minute|minutes)(?:$|[\s)\]},.!?;:])/i);
  if (minsMatch) {
    const mins = Number(minsMatch[1]);
    if (mins > 0) return clampTaskMinutes(mins);
  }

  return null;
}

/**
 * Parse optional priority tags embedded in real task title or notes (e.g. "!high", "P1", "urgent", "!low", "P3").
 */
export function parsePriorityFromText(text: string): TaskPriority | null {
  if (!text) return null;
  if (/(?:^|\s)(?:!high|#high|\[high\]|p1|urgent|critical|asap)(?:$|\s|[.,!?;:])/i.test(text)) {
    return 'high';
  }
  if (/(?:^|\s)(?:!low|#low|\[low\]|p3|someday|optional)(?:$|\s|[.,!?;:])/i.test(text)) {
    return 'low';
  }
  if (/(?:^|\s)(?:!med|!medium|#medium|\[medium\]|p2)(?:$|\s|[.,!?;:])/i.test(text)) {
    return 'medium';
  }
  return null;
}

export function resolveTaskMeta(
  task: GoogleTaskItem,
  overrides: Record<string, TaskMetaOverride>
): { priority: TaskPriority; estimatedMinutes: number; isEstimatedDefault: boolean } {
  const key = getTaskMetaKey(task.listId, task.id);
  const override = overrides[key];
  const combinedText = `${task.title} ${task.notes || ''}`;

  const priority: TaskPriority =
    override?.priority ?? parsePriorityFromText(combinedText) ?? 'medium';

  if (typeof override?.estimatedMinutes === 'number' && override.estimatedMinutes > 0) {
    return {
      priority,
      estimatedMinutes: clampTaskMinutes(override.estimatedMinutes),
      isEstimatedDefault: false,
    };
  }

  const parsedMinutes = parseDurationMinutesFromText(combinedText);
  if (parsedMinutes !== null) {
    return {
      priority,
      estimatedMinutes: parsedMinutes,
      isEstimatedDefault: false,
    };
  }

  return {
    priority,
    estimatedMinutes: DEFAULT_TASK_MINUTES,
    isEstimatedDefault: true,
  };
}

export function enrichGoogleTask(
  task: GoogleTaskItem,
  overrides: Record<string, TaskMetaOverride>
): EnrichedGoogleTask {
  const resolved = resolveTaskMeta(task, overrides);
  return {
    ...task,
    metaKey: getTaskMetaKey(task.listId, task.id),
    dateKey: extractTaskDateKey(task.due),
    ...resolved,
  };
}

export function sortTasksByPriority(tasks: EnrichedGoogleTask[]): EnrichedGoogleTask[] {
  return [...tasks].sort((a, b) => {
    // Incomplete tasks always come before completed
    if (a.status !== b.status) {
      return a.status === 'needsAction' ? -1 : 1;
    }
    // Priority: high (0) < medium (1) < low (2)
    const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    if (pDiff !== 0) return pDiff;
    // Longer estimated effort first inside same priority
    if (a.estimatedMinutes !== b.estimatedMinutes) {
      return b.estimatedMinutes - a.estimatedMinutes;
    }
    return a.title.localeCompare(b.title);
  });
}

export interface DayTaskBucket {
  day: WeekDayInfo;
  tasks: EnrichedGoogleTask[];
  activeMinutes: number;
  totalMinutes: number;
  completedCount: number;
  activeCount: number;
}

export interface WeeklyTaskBoard {
  days: DayTaskBucket[];
  overdue: EnrichedGoogleTask[];
  unscheduled: EnrichedGoogleTask[];
  weekActiveMinutes: number;
  weekTotalMinutes: number;
  weekActiveCount: number;
  weekCompletedCount: number;
  todayActiveMinutes: number;
  todayActiveCount: number;
  todayTopTasks: EnrichedGoogleTask[];
}

export function groupTasksByWeek(
  rawTasks: GoogleTaskItem[],
  weekDays: WeekDayInfo[],
  overrides: Record<string, TaskMetaOverride>,
  todayKey: string,
  showCompleted: boolean
): WeeklyTaskBoard {
  const dayMap = new Map<string, EnrichedGoogleTask[]>();
  for (const d of weekDays) {
    dayMap.set(d.dateKey, []);
  }
  const overdue: EnrichedGoogleTask[] = [];
  const unscheduled: EnrichedGoogleTask[] = [];

  for (const raw of rawTasks) {
    const task = enrichGoogleTask(raw, overrides);
    if (!showCompleted && task.status === 'completed') {
      continue;
    }

    if (!task.dateKey) {
      unscheduled.push(task);
    } else if (dayMap.has(task.dateKey)) {
      dayMap.get(task.dateKey)!.push(task);
    } else if (task.dateKey < todayKey && task.status === 'needsAction') {
      overdue.push(task);
    }
  }

  let weekActiveMinutes = 0;
  let weekTotalMinutes = 0;
  let weekActiveCount = 0;
  let weekCompletedCount = 0;

  const days: DayTaskBucket[] = weekDays.map((day) => {
    const sorted = sortTasksByPriority(dayMap.get(day.dateKey) || []);
    let activeMinutes = 0;
    let totalMinutes = 0;
    let completedCount = 0;
    let activeCount = 0;

    for (const t of sorted) {
      totalMinutes += t.estimatedMinutes;
      if (t.status === 'completed') {
        completedCount += 1;
      } else {
        activeMinutes += t.estimatedMinutes;
        activeCount += 1;
      }
    }

    weekActiveMinutes += activeMinutes;
    weekTotalMinutes += totalMinutes;
    weekActiveCount += activeCount;
    weekCompletedCount += completedCount;

    return {
      day,
      tasks: sorted,
      activeMinutes,
      totalMinutes,
      completedCount,
      activeCount,
    };
  });

  // Compute today's summary regardless of current weekOffset
  const todayTasksAll = sortTasksByPriority(
    rawTasks
      .map((raw) => enrichGoogleTask(raw, overrides))
      .filter((t) => t.dateKey === todayKey && t.status === 'needsAction')
  );
  const todayActiveMinutes = todayTasksAll.reduce((sum, t) => sum + t.estimatedMinutes, 0);

  return {
    days,
    overdue: sortTasksByPriority(overdue),
    unscheduled: sortTasksByPriority(unscheduled),
    weekActiveMinutes,
    weekTotalMinutes,
    weekActiveCount,
    weekCompletedCount,
    todayActiveMinutes,
    todayActiveCount: todayTasksAll.length,
    todayTopTasks: todayTasksAll.slice(0, 3),
  };
}

export function formatHoursTotal(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe === 0) return '0h';
  if (safe < 60) return `${safe}m`;
  const hours = safe / 60;
  if (Number.isInteger(hours)) return `${hours}h`;
  return `${hours.toFixed(1).replace(/\.0$/, '')}h`;
}

export function formatTaskDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe}m`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
