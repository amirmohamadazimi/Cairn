import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pause, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type { FocusSession, FocusTag, SessionDraftInput } from '../types/focus';
import {
  CELESTIAL_CATALOG,
  determineCelestialType,
  formatClock,
  formatDateKey,
  formatMinutes,
  formatTimeOfDay,
  MAX_TAGS_PER_SESSION,
  MAX_TASK_TITLE_LENGTH,
  sanitizeTagName,
} from '../utils/focusEngine';
import { CelestialSwatch, SkyIllustration } from './SkyIllustration';

const PRESET_MINUTES = [15, 25, 45, 60, 90] as const;

interface FocusViewProps {
  sessions: FocusSession[];
  tags: FocusTag[];
  dailyGoalMinutes: number;
  currentStreak: number;
  onLogSession: (
    draft: SessionDraftInput
  ) => Promise<{ ok: true; session: FocusSession } | { ok: false; error: string }>;
  onAddTag: (
    name: string
  ) => Promise<{ ok: true; tag: FocusTag } | { ok: false; error: string }>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onUpdateDailyGoal: (minutes: number) => Promise<void>;
  onNotify: (message: string) => void;
}

export const FocusView: React.FC<FocusViewProps> = ({
  sessions,
  tags,
  dailyGoalMinutes,
  currentStreak,
  onLogSession,
  onAddTag,
  onDeleteSession,
  onUpdateDailyGoal,
  onNotify,
}) => {
  const todayKey = formatDateKey(new Date());

  const [mode, setMode] = useState<'timer' | 'quicklog'>('timer');
  const [targetMinutes, setTargetMinutes] = useState<number>(25);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(25 * 60);
  const [timerState, setTimerState] = useState<'idle' | 'running' | 'paused'>('idle');
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);

  // Task & tag form state
  const [taskTitle, setTaskTitle] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(() =>
    tags.length > 0 ? [tags[0].name] : ['Deep Work']
  );
  const [newTagInput, setNewTagInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Quick log fields
  const [quickMinutes, setQuickMinutes] = useState<number>(30);
  const [quickDateKey, setQuickDateKey] = useState<string>(todayKey);

  // Cairn inspector & daily goal editor
  const [selectedStoneId, setSelectedStoneId] = useState<string | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState(String(dailyGoalMinutes));

  const todaySessions = useMemo(
    () => sessions.filter((s) => s.dateKey === todayKey),
    [sessions, todayKey]
  );

  const todayCompletedMinutes = useMemo(
    () =>
      todaySessions
        .filter((s) => s.status === 'completed')
        .reduce((sum, s) => sum + s.durationMinutes, 0),
    [todaySessions]
  );

  const todayStoneCount = useMemo(
    () => todaySessions.filter((s) => s.status === 'completed').length,
    [todaySessions]
  );

  const goalPercent = Math.min(
    100,
    Math.round((todayCompletedMinutes / Math.max(15, dailyGoalMinutes)) * 100)
  );

  const selectedStone = useMemo(
    () => todaySessions.find((s) => s.id === selectedStoneId) || todaySessions[0] || null,
    [todaySessions, selectedStoneId]
  );

  const tagColorLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tags) map.set(t.name.toLowerCase(), t.color);
    return map;
  }, [tags]);

  // Ref for completion handler so interval never stales
  const completeRef = useRef<() => Promise<void>>(async () => {});

  const handleToggleTag = (tagName: string) => {
    setFormError(null);
    setSelectedTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === tagName.toLowerCase());
      if (exists) {
        return prev.filter((t) => t.toLowerCase() !== tagName.toLowerCase());
      }
      if (prev.length >= MAX_TAGS_PER_SESSION) {
        setFormError(`Up to ${MAX_TAGS_PER_SESSION} tags can be attached to a task.`);
        return prev;
      }
      return [...prev, tagName];
    });
  };

  const handleCreateInlineTag = async () => {
    const clean = sanitizeTagName(newTagInput);
    if (!clean) return;
    setFormError(null);
    const result = await onAddTag(clean);
    if (result.ok) {
      setNewTagInput('');
      setSelectedTags((prev) => {
        if (prev.some((t) => t.toLowerCase() === result.tag.name.toLowerCase())) return prev;
        if (prev.length >= MAX_TAGS_PER_SESSION) return prev;
        return [...prev, result.tag.name];
      });
    } else {
      setFormError(result.error);
    }
  };

  const handleSelectPreset = (mins: number) => {
    if (timerState !== 'idle') return;
    setTargetMinutes(mins);
    setRemainingSeconds(mins * 60);
  };

  const handleStartTimer = () => {
    setFormError(null);
    if (!taskTitle.trim()) {
      setFormError('Enter what you are focusing on before starting the timer.');
      return;
    }
    if (selectedTags.length === 0) {
      setFormError('Select or add at least one tag for this task.');
      return;
    }
    if (timerState === 'idle') {
      setSessionStartedAt(Date.now());
      setRemainingSeconds(targetMinutes * 60);
    }
    setTimerState('running');
  };

  const finishActiveSession = async (status: 'completed' | 'abandoned') => {
    const elapsedSec = targetMinutes * 60 - remainingSeconds;
    const elapsedMins =
      status === 'completed' && remainingSeconds === 0
        ? targetMinutes
        : Math.max(1, Math.round(elapsedSec / 60));

    const result = await onLogSession({
      taskTitle,
      tags: selectedTags,
      durationMinutes: elapsedMins,
      targetMinutes,
      status,
      dateKey: formatDateKey(new Date()),
      startedAtMs: sessionStartedAt || Date.now(),
    });

    if (result.ok) {
      setTimerState('idle');
      setRemainingSeconds(targetMinutes * 60);
      setSessionStartedAt(null);
      setTaskTitle('');
      setSelectedStoneId(result.session.id);
      const skyName = CELESTIAL_CATALOG[result.session.celestialType].name;
      onNotify(
        status === 'completed'
          ? `Added ${skyName} to your sky (${formatMinutes(result.session.durationMinutes)})`
          : `Logged unfinished session (${formatMinutes(result.session.durationMinutes)})`
      );
    } else {
      setFormError(result.error);
    }
  };

  completeRef.current = async () => {
    await finishActiveSession('completed');
  };

  useEffect(() => {
    if (timerState !== 'running') return;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          void completeRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerState]);

  const handleQuickLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const result = await onLogSession({
      taskTitle,
      tags: selectedTags,
      durationMinutes: quickMinutes,
      targetMinutes: quickMinutes,
      status: 'completed',
      dateKey: quickDateKey,
      startedAtMs: Date.now(),
    });
    if (result.ok) {
      setTaskTitle('');
      if (quickDateKey === todayKey) {
        setSelectedStoneId(result.session.id);
      }
      const skyName = CELESTIAL_CATALOG[result.session.celestialType].name;
      onNotify(`Logged ${formatMinutes(result.session.durationMinutes)} · Added ${skyName}`);
    } else {
      setFormError(result.error);
    }
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(goalInput);
    if (Number.isFinite(parsed)) {
      await onUpdateDailyGoal(parsed);
    }
    setEditingGoal(false);
  };

  const totalSec = targetMinutes * 60;
  const progressRatio = timerState === 'idle' ? 0 : (totalSec - remainingSeconds) / totalSec;
  const projectedCelestialType = determineCelestialType(
    mode === 'timer' ? targetMinutes : quickMinutes,
    'completed'
  );
  const projectedCelestial = CELESTIAL_CATALOG[projectedCelestialType];

  // Progress arc geometry
  const ringRadius = 78;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);

  return (
    <div className="space-y-8">
      {/* Main 2-column balanced focal stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column: Focus Timer / Quick Log Controls */}
        <section
          aria-label="Focus session controls"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6"
        >
          <div className="space-y-6">
            {/* Mode switch + projected stone metadata */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div
                role="tablist"
                aria-label="Session entry mode"
                className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'timer'}
                  onClick={() => {
                    setMode('timer');
                    setFormError(null);
                  }}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'timer'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Focus Timer
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'quicklog'}
                  onClick={() => {
                    if (timerState === 'running') return;
                    setMode('quicklog');
                    setFormError(null);
                  }}
                  disabled={timerState === 'running'}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                    mode === 'quicklog'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Log Past Task
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600">
                <CelestialSwatch type={projectedCelestialType} size={22} />
                <span>Earns {projectedCelestial.name}</span>
              </div>
            </div>

            {/* Task Title Input */}
            <div className="space-y-2">
              <label
                htmlFor="focus-task-title"
                className="block text-sm font-medium text-slate-700"
              >
                Current task
              </label>
              <input
                id="focus-task-title"
                type="text"
                maxLength={MAX_TASK_TITLE_LENGTH}
                value={taskTitle}
                onChange={(e) => {
                  setTaskTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="What are you focusing on?"
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 transition-colors"
              />
            </div>

            {/* Multi-Tag Picker + Inline Tag Creation */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-700">
                  Tags{' '}
                  <span className="text-xs font-normal text-slate-400">
                    ({selectedTags.length}/{MAX_TAGS_PER_SESSION})
                  </span>
                </span>
                <span className="text-xs text-slate-400">Select or add custom tags</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {tags.map((tag) => {
                  const active = selectedTags.some(
                    (t) => t.toLowerCase() === tag.name.toLowerCase()
                  );
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => handleToggleTag(tag.name)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: active ? '#5EEAD4' : tag.color }}
                        aria-hidden="true"
                      />
                      <span>{tag.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  aria-label="New tag name"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCreateInlineTag();
                    }
                  }}
                  maxLength={32}
                  placeholder="Create a new tag..."
                  className="flex-1 min-w-0 px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateInlineTag()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add tag</span>
                </button>
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {formError}
              </p>
            )}
          </div>

          {/* Mode Body: Live Timer OR Quick Log Form */}
          {mode === 'timer' ? (
            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-6">
              {/* Circular minimalist dial + tabular clock */}
              <div className="flex flex-col sm:flex-row items-center gap-5 sm:gap-6 w-full sm:w-auto">
                <div className="relative w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 176 176" aria-hidden="true">
                    <circle
                      cx="88"
                      cy="88"
                      r={ringRadius}
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth="5"
                    />
                    <circle
                      cx="88"
                      cy="88"
                      r={ringRadius}
                      fill="none"
                      stroke={timerState === 'running' ? '#0D9488' : '#0F172A'}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-[stroke-dashoffset] duration-300"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span
                      data-testid="timer-display"
                      className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900"
                    >
                      {formatClock(remainingSeconds)}
                    </span>
                    <span className="text-xs text-slate-500 mt-1">
                      {timerState === 'idle'
                        ? `${targetMinutes} min block`
                        : timerState === 'running'
                        ? 'Focusing'
                        : 'Paused'}
                    </span>
                  </div>
                </div>

                {/* Preset duration buttons */}
                <div className="space-y-2.5 w-full sm:w-auto text-center sm:text-left">
                  <span className="block text-xs font-medium text-slate-500">Duration</span>
                  <div className="flex flex-wrap justify-center sm:justify-start sm:grid sm:grid-cols-3 gap-1.5">
                    {PRESET_MINUTES.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        disabled={timerState !== 'idle'}
                        onClick={() => handleSelectPreset(mins)}
                        className={`min-w-[50px] px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                          targetMinutes === mins
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Primary Timer Actions */}
              <div className="flex flex-col gap-2.5 w-full sm:w-44 shrink-0">
                {timerState === 'idle' && (
                  <button
                    type="button"
                    onClick={handleStartTimer}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>Start focus</span>
                  </button>
                )}

                {timerState === 'running' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTimerState('paused')}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <Pause className="w-4 h-4" aria-hidden="true" />
                      <span>Pause</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void finishActiveSession('completed')}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Finish &amp; illuminate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void finishActiveSession('abandoned')}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-500 hover:text-red-600 transition-colors whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Abandon</span>
                    </button>
                  </>
                )}

                {timerState === 'paused' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTimerState('running')}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <Play className="w-4 h-4" aria-hidden="true" />
                      <span>Resume</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void finishActiveSession('completed')}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Finish &amp; illuminate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTimerState('idle');
                        setRemainingSeconds(targetMinutes * 60);
                        setSessionStartedAt(null);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleQuickLogSubmit(e)}
              className="pt-4 border-t border-slate-100 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="quick-duration"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Minutes focused
                  </label>
                  <input
                    id="quick-duration"
                    type="number"
                    min={1}
                    max={480}
                    value={quickMinutes}
                    onChange={(e) => setQuickMinutes(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="quick-date"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Date
                  </label>
                  <input
                    id="quick-date"
                    type="date"
                    max={todayKey}
                    value={quickDateKey}
                    onChange={(e) => setQuickDateKey(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-1.5">
                  {PRESET_MINUTES.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setQuickMinutes(mins)}
                      className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors ${
                        quickMinutes === mins
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Log &amp; add to sky</span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Right Column: Live Today's Sky Stage */}
        <section
          aria-label="Today's night sky"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-5"
        >
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Today&apos;s Sky</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {todayStoneCount} {todayStoneCount === 1 ? 'object' : 'objects'} illuminated
                <span aria-hidden="true"> · </span>
                {currentStreak}d streak
              </p>
            </div>
            <div className="text-right">
              <span className="font-mono tabular-nums text-lg font-semibold text-slate-900">
                {formatMinutes(todayCompletedMinutes)}
              </span>
              {!editingGoal ? (
                <button
                  type="button"
                  onClick={() => {
                    setGoalInput(String(dailyGoalMinutes));
                    setEditingGoal(true);
                  }}
                  className="block ml-auto text-xs text-slate-500 hover:text-slate-900 transition-colors"
                >
                  of {formatMinutes(dailyGoalMinutes)} goal
                </button>
              ) : (
                <form
                  onSubmit={(e) => void handleSaveGoal(e)}
                  className="flex items-center justify-end gap-1.5 mt-1"
                >
                  <input
                    type="number"
                    aria-label="Daily focus goal in minutes"
                    min={15}
                    max={720}
                    value={goalInput}
                    onChange={(e) => setGoalInput(e.target.value)}
                    className="w-16 px-2 py-0.5 text-xs font-mono tabular-nums border border-slate-300 rounded"
                  />
                  <button
                    type="submit"
                    className="px-2 py-0.5 text-xs font-medium text-white bg-slate-900 rounded"
                  >
                    Save
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Slim Daily Goal Progress Track */}
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-600 rounded-full transition-all duration-300"
              style={{ width: `${goalPercent}%` }}
            />
          </div>

          {/* Interactive Observatory Sky Canvas */}
          <div className="flex-1 min-h-[240px] flex items-center justify-center rounded-lg overflow-hidden border border-slate-200/80">
            <SkyIllustration
              sessions={todaySessions}
              selectedSessionId={selectedStone?.id || null}
              onSelectSession={(s) => setSelectedStoneId(s.id)}
              activePreview={
                timerState !== 'idle'
                  ? {
                      celestialType: projectedCelestialType,
                      progress: progressRatio,
                      isRunning: timerState === 'running',
                    }
                  : null
              }
            />
          </div>

          {/* Selected Celestial Inspector Strip */}
          {selectedStone ? (
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {selectedStone.taskTitle}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                  <span>{CELESTIAL_CATALOG[selectedStone.celestialType].name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedStone.tags.join(' · ')}</span>
                </div>
              </div>
              <span className="font-mono tabular-nums text-xs font-medium text-slate-700 shrink-0">
                {formatMinutes(selectedStone.durationMinutes)}
              </span>
            </div>
          ) : (
            <p className="pt-3 border-t border-slate-100 text-xs text-slate-500">
              Each completed session illuminates a star, sun, planet, nebula, or wormhole in your sky.
            </p>
          )}
        </section>
      </div>

      {/* Bottom Section: Today's Logged Tasks Table */}
      <section aria-label="Today's sessions" className="bg-white border border-slate-200 rounded-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">Today&apos;s Log</h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {todaySessions.length} {todaySessions.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {todaySessions.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">No sessions logged today yet</p>
            <p className="text-xs text-slate-500">
              Start a focus block above or switch to Log Past Task to record earlier work.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Task</th>
                  <th className="py-3 px-4">Tags</th>
                  <th className="py-3 px-4">Sky Object</th>
                  <th className="py-3 px-4 text-right">Time</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-6 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {todaySessions.map((session) => {
                  const celestial = CELESTIAL_CATALOG[session.celestialType];
                  const isSelected = selectedStone?.id === session.id;
                  return (
                    <tr
                      key={session.id}
                      onClick={() => setSelectedStoneId(session.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-slate-50/90' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <td className="py-3 px-6 font-medium text-slate-900 max-w-xs truncate">
                        {session.taskTitle}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {session.tags.map((tag, idx) => (
                          <React.Fragment key={tag}>
                            {idx > 0 && (
                              <span aria-hidden="true" className="mx-1.5 text-slate-300">
                                ·
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="w-1.5 h-1.5 rounded-full inline-block"
                                style={{
                                  backgroundColor:
                                    tagColorLookup.get(tag.toLowerCase()) || '#64748B',
                                }}
                                aria-hidden="true"
                              />
                              <span>{tag}</span>
                            </span>
                          </React.Fragment>
                        ))}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 text-xs text-slate-600">
                          <CelestialSwatch type={session.celestialType} size={20} />
                          <span>{celestial.name}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {formatTimeOfDay(session.startedAtMs)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-sm font-medium text-slate-900 whitespace-nowrap">
                        {formatMinutes(session.durationMinutes)}
                      </td>
                      <td
                        className="py-3 px-6 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          aria-label={`Delete session ${session.taskTitle}`}
                          onClick={() => void onDeleteSession(session.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
