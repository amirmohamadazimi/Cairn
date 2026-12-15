import React, { useState } from 'react';
import { CheckCircle2, Circle, Play, Plus, Target, Trash2 } from 'lucide-react';
import type { DailyGoalItem } from '../types/focus';
import { formatDateKey, formatMinutes } from '../utils/focusEngine';

interface DailyGoalsPanelProps {
  dailyGoals: DailyGoalItem[];
  todayCompletedMinutes: number;
  dailyGoalMinutes: number;
  onUpdateDailyGoalMinutes: (minutes: number) => Promise<void>;
  onAddDailyGoal: (title: string) => { ok: true; goal: DailyGoalItem } | { ok: false; error: string };
  onToggleDailyGoal: (goalId: string) => void;
  onDeleteDailyGoal: (goalId: string) => void;
  onPickGoalForFocus: (title: string) => void;
}

export const DailyGoalsPanel: React.FC<DailyGoalsPanelProps> = ({
  dailyGoals,
  todayCompletedMinutes,
  dailyGoalMinutes,
  onUpdateDailyGoalMinutes,
  onAddDailyGoal,
  onToggleDailyGoal,
  onDeleteDailyGoal,
  onPickGoalForFocus,
}) => {
  const todayKey = formatDateKey(new Date());
  const todayGoals = dailyGoals.filter((g) => g.dateKey === todayKey);
  const completedGoalCount = todayGoals.filter((g) => g.completed).length;

  const [goalText, setGoalText] = useState('');
  const [goalError, setGoalError] = useState<string | null>(null);
  const [editingMinutes, setEditingMinutes] = useState(false);
  const [minutesInput, setMinutesInput] = useState(String(dailyGoalMinutes));

  const timePercent = Math.min(
    100,
    Math.round((todayCompletedMinutes / Math.max(15, dailyGoalMinutes)) * 100)
  );

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    setGoalError(null);
    const res = onAddDailyGoal(goalText);
    if (res.ok) {
      setGoalText('');
    } else {
      setGoalError(res.error);
    }
  };

  const handleSaveMinutes = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(minutesInput);
    if (Number.isFinite(parsed)) {
      await onUpdateDailyGoalMinutes(parsed);
    }
    setEditingMinutes(false);
  };

  return (
    <section
      aria-label="My Daily Goals"
      className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4"
    >
      <div className="space-y-3">
        {/* Header + Editable Daily Focus Target */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Target className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                My Daily Goals
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {todayGoals.length > 0
                  ? `${completedGoalCount} of ${todayGoals.length} goals done today`
                  : 'Set your own priorities and daily focus target'}
              </p>
            </div>
          </div>

          <div className="text-right">
            {!editingMinutes ? (
              <button
                type="button"
                onClick={() => {
                  setMinutesInput(String(dailyGoalMinutes));
                  setEditingMinutes(true);
                }}
                className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
              >
                {formatMinutes(todayCompletedMinutes)} / {formatMinutes(dailyGoalMinutes)} target
              </button>
            ) : (
              <form
                onSubmit={(e) => void handleSaveMinutes(e)}
                className="flex items-center gap-1.5"
              >
                <input
                  type="number"
                  aria-label="Daily focus target minutes"
                  min={15}
                  max={720}
                  value={minutesInput}
                  onChange={(e) => setMinutesInput(e.target.value)}
                  className="w-16 px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded"
                >
                  Save
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Daily Time Goal Bar */}
        <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-teal-500 rounded-full transition-all duration-300"
            style={{ width: `${timePercent}%` }}
          />
        </div>

        {/* Add Custom Daily Goal Input */}
        <form onSubmit={handleAddGoal} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            aria-label="New daily goal"
            maxLength={120}
            value={goalText}
            onChange={(e) => {
              setGoalText(e.target.value);
              if (goalError) setGoalError(null);
            }}
            placeholder="Add a goal for today (e.g. Finish 2 deep 50/10 blocks)..."
            className="flex-1 min-w-0 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-teal-500 transition-colors"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add goal</span>
          </button>
        </form>

        {goalError && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {goalError}
          </p>
        )}
      </div>

      {/* Today's Custom Goals List */}
      {todayGoals.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
          No personal daily goals added yet. Write your top 1–3 priorities for today above.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-56 overflow-y-auto pr-1">
          {todayGoals.map((goal) => (
            <li
              key={goal.id}
              className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
            >
              <button
                type="button"
                onClick={() => onToggleDailyGoal(goal.id)}
                aria-pressed={goal.completed}
                aria-label={`Toggle goal ${goal.title}`}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
              >
                {goal.completed ? (
                  <CheckCircle2
                    className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`text-sm truncate ${
                    goal.completed
                      ? 'line-through text-slate-400 dark:text-slate-500'
                      : 'font-medium text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {goal.title}
                </span>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                {!goal.completed && (
                  <button
                    type="button"
                    onClick={() => onPickGoalForFocus(goal.title)}
                    aria-label={`Focus on goal ${goal.title}`}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 rounded-md hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>Focus</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteDailyGoal(goal.id)}
                  aria-label={`Delete goal ${goal.title}`}
                  className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
