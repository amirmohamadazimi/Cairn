import type {
  AstralRank,
  CelestialMeta,
  CelestialType,
  ConsistencyCell,
  DailySeriesPoint,
  FocusSession,
  FocusTag,
  SessionDraftInput,
  SessionStatus,
  StreakSummary,
  TagBreakdownItem,
} from '../types/focus';

export const MAX_TASK_TITLE_LENGTH = 120;
export const MAX_TAG_NAME_LENGTH = 32;
export const MAX_TAGS_PER_SESSION = 5;
export const MIN_DURATION_MINUTES = 1;
export const MAX_DURATION_MINUTES = 480;
export const MIN_DAILY_GOAL_MINUTES = 15;
export const MAX_DAILY_GOAL_MINUTES = 720;

export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
export const DATE_KEY_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export const TAG_COLOR_PALETTE: readonly string[] = [
  '#0D9488', // Mineral Teal
  '#2563EB', // Cobalt Slate
  '#D97706', // Ochre Sandstone
  '#7C3AED', // Amethyst Ink
  '#059669', // Serpentine Moss
  '#DC2626', // Iron Oxide
  '#475569', // Graphite
  '#0284C7', // Glacial Blue
];

export const CELESTIAL_CATALOG: Record<CelestialType, CelestialMeta> = {
  meteor: {
    type: 'meteor',
    name: 'Fading Meteor',
    subtitle: 'Unfinished session',
    minMinutes: 0,
    primaryColor: '#94A3B8',
    secondaryColor: '#475569',
    glowColor: 'rgba(148, 163, 184, 0.35)',
  },
  star: {
    type: 'star',
    name: 'North Star',
    subtitle: '1 – 24 min focus',
    minMinutes: 1,
    primaryColor: '#FEF08A',
    secondaryColor: '#F59E0B',
    glowColor: 'rgba(254, 240, 138, 0.45)',
  },
  sun: {
    type: 'sun',
    name: 'Radiant Sun',
    subtitle: '25 – 44 min focus',
    minMinutes: 25,
    primaryColor: '#FDBA74',
    secondaryColor: '#EA580C',
    glowColor: 'rgba(251, 146, 60, 0.48)',
  },
  jupiter: {
    type: 'jupiter',
    name: 'Banded Jupiter',
    subtitle: '45 – 59 min focus',
    minMinutes: 45,
    primaryColor: '#FDE68A',
    secondaryColor: '#C2410C',
    glowColor: 'rgba(234, 179, 8, 0.35)',
  },
  nebula: {
    type: 'nebula',
    name: 'Astral Nebula',
    subtitle: '60 – 89 min focus',
    minMinutes: 60,
    primaryColor: '#5EEAD4',
    secondaryColor: '#818CF8',
    glowColor: 'rgba(129, 140, 248, 0.48)',
  },
  wormhole: {
    type: 'wormhole',
    name: 'Cosmic Wormhole',
    subtitle: '90+ min deep focus',
    minMinutes: 90,
    primaryColor: '#38BDF8',
    secondaryColor: '#A855F7',
    glowColor: 'rgba(56, 189, 248, 0.55)',
  },
};

export const COLLECTIBLE_CELESTIALS: readonly CelestialType[] = [
  'star',
  'sun',
  'jupiter',
  'nebula',
  'wormhole',
];

const ASTRAL_RANKS: readonly { level: number; name: string; minMinutes: number }[] = [
  { level: 1, name: 'Stargazer', minMinutes: 0 },
  { level: 2, name: 'Navigator', minMinutes: 180 }, // 3h
  { level: 3, name: 'Astronomer', minMinutes: 600 }, // 10h
  { level: 4, name: 'Celestialist', minMinutes: 1500 }, // 25h
  { level: 5, name: 'Cosmographer', minMinutes: 3600 }, // 60h
];

const LEGACY_STONE_TO_CELESTIAL: Record<string, CelestialType> = {
  pebble: 'meteor',
  slate: 'star',
  sandstone: 'sun',
  serpentine: 'jupiter',
  obsidian: 'nebula',
  quartz: 'wormhole',
};

export function normalizeCelestialType(raw: unknown, durationMinutes: number, status: SessionStatus): CelestialType {
  if (typeof raw === 'string') {
    if (raw in CELESTIAL_CATALOG) return raw as CelestialType;
    if (raw in LEGACY_STONE_TO_CELESTIAL) return LEGACY_STONE_TO_CELESTIAL[raw];
  }
  return determineCelestialType(durationMinutes, status);
}

export function determineCelestialType(durationMinutes: number, status: SessionStatus): CelestialType {
  if (status === 'abandoned') {
    return 'meteor';
  }
  if (durationMinutes >= 90) return 'wormhole';
  if (durationMinutes >= 60) return 'nebula';
  if (durationMinutes >= 45) return 'jupiter';
  if (durationMinutes >= 25) return 'sun';
  return 'star';
}

export function getAstralRank(totalCompletedMinutes: number): AstralRank {
  const safeMinutes = Math.max(0, Math.floor(totalCompletedMinutes));
  let activeIndex = 0;
  for (let i = 0; i < ASTRAL_RANKS.length; i += 1) {
    if (safeMinutes >= ASTRAL_RANKS[i].minMinutes) {
      activeIndex = i;
    }
  }
  const current = ASTRAL_RANKS[activeIndex];
  const next = ASTRAL_RANKS[activeIndex + 1] ?? null;

  if (!next) {
    return {
      level: current.level,
      name: current.name,
      minMinutes: current.minMinutes,
      nextTierMinutes: null,
      progressPercent: 100,
    };
  }

  const span = next.minMinutes - current.minMinutes;
  const gained = safeMinutes - current.minMinutes;
  const progressPercent = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));

  return {
    level: current.level,
    name: current.name,
    minMinutes: current.minMinutes,
    nextTierMinutes: next.minMinutes,
    progressPercent,
  };
}

export function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return formatDateKey(d);
}

export function getLastNDaysKeys(days: number, referenceDate: Date = new Date()): string[] {
  const todayKey = formatDateKey(referenceDate);
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    keys.push(shiftDateKey(todayKey, -i));
  }
  return keys;
}

export function formatShortDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatWeekdayShort(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatMinutes(totalMinutes: number): string {
  const rounded = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes exact remaining countdown seconds from a wall-clock target epoch.
 * Immune to browser background tab setInterval throttling.
 */
export function computeRemainingSeconds(endAtMs: number, nowMs: number): number {
  const remainingMs = Math.max(0, endAtMs - nowMs);
  return Math.ceil(remainingMs / 1000);
}

/**
 * Computes logged elapsed minutes for a focus session based on wall-clock delta.
 */
export function computeElapsedMinutes(
  targetMinutes: number,
  remainingSeconds: number,
  completedNaturally: boolean
): number {
  if (completedNaturally || remainingSeconds <= 0) {
    return Math.max(MIN_DURATION_MINUTES, Math.min(MAX_DURATION_MINUTES, Math.round(targetMinutes)));
  }
  const elapsedSec = Math.max(0, targetMinutes * 60 - remainingSeconds);
  return Math.max(
    MIN_DURATION_MINUTES,
    Math.min(MAX_DURATION_MINUTES, Math.round(elapsedSec / 60))
  );
}

export function formatTimeOfDay(epochMs: number): string {
  const d = new Date(epochMs);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function sanitizeTaskTitle(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_TASK_TITLE_LENGTH);
}

export function sanitizeTagName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_NAME_LENGTH);
}

export function normalizeTagList(tags: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of tags) {
    const clean = sanitizeTagName(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(clean);
    if (normalized.length >= MAX_TAGS_PER_SESSION) break;
  }
  return normalized;
}

export function isValidHexColor(color: string): boolean {
  return HEX_COLOR_REGEX.test(color);
}

export function validateSessionDraft(
  draft: SessionDraftInput
): { valid: true; sanitized: SessionDraftInput } | { valid: false; error: string } {
  const taskTitle = sanitizeTaskTitle(draft.taskTitle);
  if (taskTitle.length < 1) {
    return { valid: false, error: 'Please enter a task name before logging.' };
  }
  const tags = normalizeTagList(draft.tags);
  if (tags.length === 0) {
    return { valid: false, error: 'Select or add at least one tag for this task.' };
  }
  const durationMinutes = Math.round(Number(draft.durationMinutes));
  const targetMinutes = Math.round(Number(draft.targetMinutes));
  if (
    !Number.isFinite(durationMinutes) ||
    durationMinutes < MIN_DURATION_MINUTES ||
    durationMinutes > MAX_DURATION_MINUTES
  ) {
    return {
      valid: false,
      error: `Duration must be between ${MIN_DURATION_MINUTES} and ${MAX_DURATION_MINUTES} minutes.`,
    };
  }
  if (
    !Number.isFinite(targetMinutes) ||
    targetMinutes < MIN_DURATION_MINUTES ||
    targetMinutes > MAX_DURATION_MINUTES
  ) {
    return {
      valid: false,
      error: `Target duration must be between ${MIN_DURATION_MINUTES} and ${MAX_DURATION_MINUTES} minutes.`,
    };
  }
  if (!DATE_KEY_REGEX.test(draft.dateKey)) {
    return { valid: false, error: 'Invalid date selected.' };
  }
  return {
    valid: true,
    sanitized: {
      ...draft,
      taskTitle,
      tags,
      durationMinutes,
      targetMinutes,
    },
  };
}

export function buildDailySeries(
  sessions: FocusSession[],
  days: number,
  referenceDate: Date = new Date()
): DailySeriesPoint[] {
  const keys = getLastNDaysKeys(days, referenceDate);
  const map = new Map<string, DailySeriesPoint>();

  for (const key of keys) {
    map.set(key, {
      dateKey: key,
      shortLabel: formatShortDate(key),
      dayName: formatWeekdayShort(key),
      totalMinutes: 0,
      completedCount: 0,
      abandonedCount: 0,
      byTag: {},
    });
  }

  for (const session of sessions) {
    const bucket = map.get(session.dateKey);
    if (!bucket) continue;
    if (session.status === 'completed') {
      bucket.totalMinutes += session.durationMinutes;
      bucket.completedCount += 1;
      const primaryTag = session.tags[0] || 'Untagged';
      bucket.byTag[primaryTag] = (bucket.byTag[primaryTag] || 0) + session.durationMinutes;
    } else {
      bucket.abandonedCount += 1;
    }
  }

  return keys.map((k) => map.get(k)!);
}

export function buildTagBreakdown(
  sessions: FocusSession[],
  tags: FocusTag[]
): TagBreakdownItem[] {
  const colorMap = new Map<string, string>();
  for (const t of tags) {
    colorMap.set(t.name.toLowerCase(), t.color);
  }

  const completed = sessions.filter((s) => s.status === 'completed');
  const totals = new Map<string, { display: string; minutes: number; count: number }>();

  let totalTaggedMinutes = 0;
  for (const session of completed) {
    const sessionTags = session.tags.length > 0 ? session.tags : ['Untagged'];
    // Split session minutes evenly when multiple tags are attached so percentages sum to 100%
    const shareMinutes = session.durationMinutes / sessionTags.length;
    for (const tag of sessionTags) {
      const key = tag.toLowerCase();
      const prev = totals.get(key) || { display: tag, minutes: 0, count: 0 };
      prev.minutes += shareMinutes;
      prev.count += 1;
      totals.set(key, prev);
      totalTaggedMinutes += shareMinutes;
    }
  }

  const items: TagBreakdownItem[] = [];
  let paletteIdx = 0;
  for (const [key, info] of totals.entries()) {
    const color =
      colorMap.get(key) ?? TAG_COLOR_PALETTE[paletteIdx % TAG_COLOR_PALETTE.length];
    paletteIdx += 1;
    const roundedMinutes = Math.round(info.minutes);
    const sharePercent =
      totalTaggedMinutes > 0 ? Math.round((info.minutes / totalTaggedMinutes) * 100) : 0;
    items.push({
      tag: info.display,
      color,
      totalMinutes: roundedMinutes,
      sessionCount: info.count,
      sharePercent,
    });
  }

  return items.sort((a, b) => b.totalMinutes - a.totalMinutes);
}

export function calculateStreak(
  sessions: FocusSession[],
  referenceDate: Date = new Date()
): StreakSummary {
  const activeDates = new Set<string>();
  for (const session of sessions) {
    if (session.status === 'completed' && session.durationMinutes > 0) {
      activeDates.add(session.dateKey);
    }
  }

  if (activeDates.size === 0) {
    return { currentStreak: 0, longestStreak: 0, activeDaysTotal: 0 };
  }

  const todayKey = formatDateKey(referenceDate);
  const yesterdayKey = shiftDateKey(todayKey, -1);

  let currentStreak = 0;
  let cursor: string | null = null;
  if (activeDates.has(todayKey)) {
    cursor = todayKey;
  } else if (activeDates.has(yesterdayKey)) {
    cursor = yesterdayKey;
  }

  while (cursor && activeDates.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  const sorted = Array.from(activeDates).sort();
  let longestStreak = 0;
  let run = 0;
  let prevKey: string | null = null;
  for (const dateKey of sorted) {
    if (prevKey && shiftDateKey(prevKey, 1) === dateKey) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevKey = dateKey;
  }

  return {
    currentStreak,
    longestStreak,
    activeDaysTotal: activeDates.size,
  };
}

export function buildConsistencyGrid(
  sessions: FocusSession[],
  dailyGoalMinutes: number,
  referenceDate: Date = new Date()
): ConsistencyCell[] {
  const keys = getLastNDaysKeys(28, referenceDate);
  const minutesByDay = new Map<string, { minutes: number; count: number }>();

  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    const prev = minutesByDay.get(s.dateKey) || { minutes: 0, count: 0 };
    prev.minutes += s.durationMinutes;
    prev.count += 1;
    minutesByDay.set(s.dateKey, prev);
  }

  const goal = Math.max(30, dailyGoalMinutes);
  return keys.map((dateKey) => {
    const entry = minutesByDay.get(dateKey) || { minutes: 0, count: 0 };
    const ratio = entry.minutes / goal;
    let intensity: 0 | 1 | 2 | 3 | 4 = 0;
    if (entry.minutes > 0) {
      if (ratio >= 1) intensity = 4;
      else if (ratio >= 0.65) intensity = 3;
      else if (ratio >= 0.35) intensity = 2;
      else intensity = 1;
    }
    return {
      dateKey,
      shortLabel: formatShortDate(dateKey),
      totalMinutes: entry.minutes,
      intensity,
      sessionCount: entry.count,
    };
  });
}

export function getCelestialCounts(sessions: FocusSession[]): Record<CelestialType, number> {
  const counts: Record<CelestialType, number> = {
    meteor: 0,
    star: 0,
    sun: 0,
    jupiter: 0,
    nebula: 0,
    wormhole: 0,
  };
  for (const s of sessions) {
    counts[s.celestialType] = (counts[s.celestialType] || 0) + 1;
  }
  return counts;
}

export function createSeedData(referenceDate: Date = new Date()): {
  tags: FocusTag[];
  sessions: FocusSession[];
} {
  const baseMs = referenceDate.getTime();
  const tags: FocusTag[] = [
    { id: 'tag-deep-work', name: 'Deep Work', color: '#0D9488', createdAtMs: baseMs - 14 * 86400000 },
    { id: 'tag-design', name: 'Design', color: '#D97706', createdAtMs: baseMs - 14 * 86400000 },
    { id: 'tag-study', name: 'Study', color: '#2563EB', createdAtMs: baseMs - 14 * 86400000 },
    { id: 'tag-writing', name: 'Writing', color: '#7C3AED', createdAtMs: baseMs - 14 * 86400000 },
    { id: 'tag-planning', name: 'Planning', color: '#059669', createdAtMs: baseMs - 14 * 86400000 },
  ];

  const todayKey = formatDateKey(referenceDate);
  const makeSession = (
    id: string,
    daysAgo: number,
    hour: number,
    taskTitle: string,
    sessionTags: string[],
    durationMinutes: number,
    status: SessionStatus = 'completed'
  ): FocusSession => {
    const dateKey = shiftDateKey(todayKey, -daysAgo);
    const d = parseDateKey(dateKey);
    d.setHours(hour, 15, 0, 0);
    return {
      id,
      taskTitle,
      tags: sessionTags,
      durationMinutes,
      targetMinutes: durationMinutes,
      status,
      celestialType: determineCelestialType(durationMinutes, status),
      dateKey,
      startedAtMs: d.getTime(),
    };
  };

  const sessions: FocusSession[] = [
    // Today (Jupiter + Sun + North Star so today's sky immediately feels magical)
    makeSession('seed-1', 0, 9, 'Refactor analytics aggregation hooks', ['Deep Work'], 45),
    makeSession('seed-2', 0, 11, 'Draft weekly milestone review', ['Writing', 'Planning'], 25),
    makeSession('seed-2b', 0, 13, 'Review pull request feedback', ['Deep Work'], 15),
    // Yesterday (Nebula + Jupiter + Sun)
    makeSession('seed-3', 1, 9, 'Component layout audit & typography pass', ['Design', 'Deep Work'], 60),
    makeSession('seed-4', 1, 13, 'Read distributed systems chapter 4', ['Study'], 45),
    makeSession('seed-5', 1, 16, 'Sprint backlog grooming', ['Planning'], 25),
    // 2 days ago (Cosmic Wormhole + Sun + Fading Meteor)
    makeSession('seed-6', 2, 10, 'Prototype interactive timeline canvas', ['Deep Work', 'Design'], 90),
    makeSession('seed-7', 2, 15, 'Outline Q2 technical memo', ['Writing'], 30),
    makeSession('seed-8', 2, 17, 'Quick inbox triage', ['Planning'], 12, 'abandoned'),
    // 3 days ago (Jupiter + Nebula)
    makeSession('seed-9', 3, 9, 'Study TypeScript compiler internals', ['Study'], 45),
    makeSession('seed-10', 3, 14, 'Design icon grid and spacing tokens', ['Design'], 60),
    // 4 days ago (Jupiter + Sun)
    makeSession('seed-11', 4, 10, 'Write unit tests for state engine', ['Deep Work'], 50),
    makeSession('seed-12', 4, 15, 'Draft product changelog', ['Writing'], 25),
    // 5 days ago (Sun + Star)
    makeSession('seed-13', 5, 11, 'Review research notes & citations', ['Study', 'Writing'], 35),
    makeSession('seed-13b', 5, 16, 'Sketch mobile nav transitions', ['Design'], 20),
    // 6 days ago (Wormhole + Sun)
    makeSession('seed-14', 6, 9, 'Architecture sketch for sync queue', ['Deep Work', 'Planning'], 90),
    makeSession('seed-15', 6, 14, 'Explore minimal dashboard layouts', ['Design'], 25),
  ];

  return { tags, sessions };
}

export function generateSafeId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  const timePart = Date.now().toString(36);
  return `${prefix}_${timePart}_${randomPart}`;
}
