export type CelestialType =
  | 'meteor'
  | 'star'
  | 'sun'
  | 'jupiter'
  | 'nebula'
  | 'wormhole';

export type SessionStatus = 'completed' | 'abandoned';

export type NavTab = 'focus' | 'sanctuary' | 'analytics' | 'log';

export interface FocusTag {
  id: string;
  name: string;
  color: string;
  createdAtMs: number;
}

export interface FocusSession {
  id: string;
  taskTitle: string;
  tags: string[];
  durationMinutes: number;
  targetMinutes: number;
  status: SessionStatus;
  celestialType: CelestialType;
  dateKey: string; // YYYY-MM-DD in local time
  startedAtMs: number;
}

export interface UserPreferences {
  displayName: string;
  dailyGoalMinutes: number;
}

export interface CelestialMeta {
  type: CelestialType;
  name: string;
  subtitle: string;
  minMinutes: number;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
}

export interface AstralRank {
  level: number;
  name: string;
  minMinutes: number;
  nextTierMinutes: number | null;
  progressPercent: number;
}

export interface DailySeriesPoint {
  dateKey: string;
  shortLabel: string;
  dayName: string;
  totalMinutes: number;
  completedCount: number;
  abandonedCount: number;
  byTag: Record<string, number>;
}

export interface TagBreakdownItem {
  tag: string;
  color: string;
  totalMinutes: number;
  sessionCount: number;
  sharePercent: number;
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  activeDaysTotal: number;
}

export interface ConsistencyCell {
  dateKey: string;
  shortLabel: string;
  totalMinutes: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  sessionCount: number;
}

export interface SessionDraftInput {
  taskTitle: string;
  tags: string[];
  durationMinutes: number;
  targetMinutes: number;
  status: SessionStatus;
  dateKey: string;
  startedAtMs: number;
}

export type ThemeMode = 'dark' | 'light';

export type TimerPhase = 'focus' | 'rest';

export interface PomodoroPreset {
  id: string;
  label: string;
  focusMinutes: number;
  restMinutes: number;
}

export interface DailyGoalItem {
  id: string;
  title: string;
  completed: boolean;
  dateKey: string;
  createdAtMs: number;
}

export interface GoogleTaskList {
  id: string;
  title: string;
  updated?: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
  updated?: string;
  listId: string;
}

export type CelestialSkinId =
  | 'observatory'
  | 'aurora'
  | 'crimson'
  | 'cyber'
  | 'eclipse';

export type FloatingMotionMode = 'vh' | 'h' | 'v' | 'pinned';

