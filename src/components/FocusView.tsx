import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Coffee,
  Flame,
  MessageCircle,
  Orbit,
  Palette,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { FocusTimerController } from '../hooks/useFocusTimer';
import { POMODORO_PRESETS } from '../hooks/useFocusTimer';
import type { GoogleTasksState } from '../hooks/useGoogleTasks';
import type {
  CelestialSkinId,
  CelestialType,
  DailyGoalItem,
  FocusSession,
  FocusTag,
  SessionDraftInput,
} from '../types/focus';
import { CELESTIAL_SKINS, getCelestialSkin } from '../utils/celestialSkins';
import {
  CELESTIAL_CATALOG,
  formatClock,
  formatDateKey,
  formatMinutes,
  formatTimeOfDay,
  getCelestialVariantsForDuration,
  MAX_TAGS_PER_SESSION,
  MAX_TASK_TITLE_LENGTH,
  resolvePreferredCelestialType,
  sanitizeTagName,
} from '../utils/focusEngine';
import { CosmosCanvas, type CosmosCanvasHandle } from './CosmosCanvas';
import { DailyGoalsPanel } from './DailyGoalsPanel';
import { GoogleTasksPanel } from './GoogleTasksPanel';
import { CelestialSwatch } from './SkyIllustration';
import type { FormattedAuthError } from '../utils/authErrors';

const QUICK_LOG_PRESETS = [15, 25, 45, 50, 60, 90, 120, 180, 240] as const;

interface FocusViewProps {
  sessions: FocusSession[];
  tags: FocusTag[];
  dailyGoals: DailyGoalItem[];
  dailyGoalMinutes: number;
  currentStreak: number;
  timer: FocusTimerController;
  skinId: CelestialSkinId;
  onChangeSkin: (skinId: CelestialSkinId) => void;
  googleAccessToken: string | null;
  googleTasks: GoogleTasksState;
  signingIn: boolean;
  authErrorDetails: FormattedAuthError | null;
  onConnectGoogle: () => Promise<void>;
  onOpenTasksTab: () => void;
  onLogSession: (
    draft: SessionDraftInput
  ) => Promise<{ ok: true; session: FocusSession } | { ok: false; error: string }>;
  onAddTag: (
    name: string
  ) => Promise<{ ok: true; tag: FocusTag } | { ok: false; error: string }>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onUpdateDailyGoal: (minutes: number) => Promise<void>;
  onAddDailyGoal: (title: string) => { ok: true; goal: DailyGoalItem } | { ok: false; error: string };
  onToggleDailyGoal: (goalId: string) => void;
  onDeleteDailyGoal: (goalId: string) => void;
  onNotify: (message: string) => void;
}

export const FocusView: React.FC<FocusViewProps> = ({
  sessions,
  tags,
  dailyGoals,
  dailyGoalMinutes,
  currentStreak,
  timer,
  skinId,
  onChangeSkin,
  googleAccessToken,
  googleTasks,
  signingIn,
  authErrorDetails,
  onConnectGoogle,
  onOpenTasksTab,
  onLogSession,
  onAddTag,
  onDeleteSession,
  onUpdateDailyGoal,
  onAddDailyGoal,
  onToggleDailyGoal,
  onDeleteDailyGoal,
  onNotify,
}) => {
  const todayKey = formatDateKey(new Date());
  const skyRef = useRef<CosmosCanvasHandle | null>(null);
  const taskInputRef = useRef<HTMLInputElement | null>(null);
  const skinMenuRef = useRef<HTMLDivElement | null>(null);

  // Interactive physics & skin controls
  const [gravityEnabled, setGravityEnabled] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  const [aliensEnabled, setAliensEnabled] = useState(true);
  const [showSkinMenu, setShowSkinMenu] = useState(false);

  // Selected celestial body in the sky
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  // Inline new tag & quick log drawer
  const [showTagEditor, setShowTagEditor] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [showQuickLog, setShowQuickLog] = useState(false);
  const [quickMinutes, setQuickMinutes] = useState<number>(50);
  const [quickVariant, setQuickVariant] = useState<CelestialType | undefined>(undefined);
  const [quickDateKey, setQuickDateKey] = useState<string>(todayKey);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);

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

  const todayObjectCount = useMemo(
    () => todaySessions.filter((s) => s.status === 'completed').length,
    [todaySessions]
  );

  const todayGoals = useMemo(
    () => dailyGoals.filter((g) => g.dateKey === todayKey),
    [dailyGoals, todayKey]
  );
  const completedTodayGoals = useMemo(
    () => todayGoals.filter((g) => g.completed).length,
    [todayGoals]
  );

  const selectedSession = useMemo(
    () => todaySessions.find((s) => s.id === selectedSessionId) || null,
    [todaySessions, selectedSessionId]
  );

  const tagColorLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tags) map.set(t.name.toLowerCase(), t.color);
    return map;
  }, [tags]);

  useEffect(() => {
    if (timer.lastLoggedSessionId) {
      setSelectedSessionId(timer.lastLoggedSessionId);
    }
  }, [timer.lastLoggedSessionId]);

  useEffect(() => {
    if (!showSkinMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (skinMenuRef.current && !skinMenuRef.current.contains(e.target as Node)) {
        setShowSkinMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [showSkinMenu]);

  const handleCreateInlineTag = async () => {
    const clean = sanitizeTagName(newTagInput);
    if (!clean) return;
    timer.setFormError(null);
    const result = await onAddTag(clean);
    if (result.ok) {
      setNewTagInput('');
      timer.setSelectedTags((prev) => {
        if (prev.some((t) => t.toLowerCase() === result.tag.name.toLowerCase())) return prev;
        if (prev.length >= MAX_TAGS_PER_SESSION) return prev;
        return [...prev, result.tag.name];
      });
    } else {
      timer.setFormError(result.error);
    }
  };

  const handleQuickLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickError(null);
    const result = await onLogSession({
      taskTitle: quickTitle || timer.taskTitle,
      tags: timer.selectedTags,
      durationMinutes: quickMinutes,
      targetMinutes: quickMinutes,
      status: 'completed',
      dateKey: quickDateKey,
      startedAtMs: Date.now(),
      preferredCelestialType: quickVariant,
    });
    if (result.ok) {
      setQuickTitle('');
      setQuickVariant(undefined);
      setShowQuickLog(false);
      if (quickDateKey === todayKey) {
        setSelectedSessionId(result.session.id);
      }
      const skyName = CELESTIAL_CATALOG[result.session.celestialType].name;
      onNotify(`Logged ${formatMinutes(result.session.durationMinutes)} · Added ${skyName}`);
    } else {
      setQuickError(result.error);
    }
  };

  const handleLoadTaskIntoTimer = (title: string) => {
    if (timer.phase === 'rest' && timer.timerState !== 'running') {
      timer.switchPhase('focus');
    }
    timer.setTaskTitle(title);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => {
      taskInputRef.current?.focus();
    }, 260);
    onNotify(`Loaded "${title.slice(0, 36)}" into focus timer`);
  };

  const isRest = timer.phase === 'rest';
  const isFloating = timer.floatMode !== 'closed';
  const projectedCelestial = CELESTIAL_CATALOG[timer.projectedCelestialType];
  const quickVariants = useMemo(
    () => getCelestialVariantsForDuration(quickMinutes),
    [quickMinutes]
  );
  const quickCelestialType = resolvePreferredCelestialType(
    quickMinutes,
    'completed',
    quickVariant
  );

  const alienGoalContext = useMemo(
    () => ({
      completedMinutes: todayCompletedMinutes,
      dailyGoalMinutes,
      dailyGoalsTotal: todayGoals.length,
      dailyGoalsDone: completedTodayGoals,
      currentStreak,
    }),
    [todayCompletedMinutes, dailyGoalMinutes, todayGoals.length, completedTodayGoals, currentStreak]
  );

  const miniRingR = 20;
  const miniRingCirc = 2 * Math.PI * miniRingR;
  const miniRingOffset = miniRingCirc * (1 - timer.progressRatio);

  return (
    <div className="space-y-8 pb-12 min-w-0">
      {/* FULL-PAGE MONUMENTAL COSMIC PHYSICS SKY STAGE */}
      <section
        aria-label="Interactive cosmic observatory sky"
        className="relative w-full min-h-[760px] sm:min-h-[580px] h-[calc(100vh-4rem)] max-h-[840px] bg-[#050914] border-b border-slate-800/80 overflow-hidden"
      >
        {/* Live 2D Newtonian Physics Cosmos Canvas */}
        <CosmosCanvas
          ref={skyRef}
          sessions={todaySessions}
          selectedSessionId={selectedSessionId}
          onSelectSession={(s) => setSelectedSessionId(s ? s.id : null)}
          gravityEnabled={gravityEnabled}
          showTrails={showTrails}
          aliensEnabled={aliensEnabled}
          goalContext={alienGoalContext}
          phase={timer.phase}
          skinId={skinId}
          activePreview={
            timer.timerState !== 'idle'
              ? {
                  celestialType: timer.projectedCelestialType,
                  progress: timer.progressRatio,
                  isRunning: timer.timerState === 'running',
                }
              : null
          }
        />

        {/* Top Observatory HUD Row: Left Telemetry + Right Physics/Skins/Float Controls */}
        <div className="pointer-events-none absolute top-4 left-4 right-4 z-20 flex items-start justify-between gap-2">
          <div className="flex flex-col gap-2 min-w-0 max-w-md">
            <div className="pointer-events-auto inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950/82 border border-slate-700/60 text-xs text-slate-200">
              <span className="font-display font-semibold text-white">Today&apos;s Sky</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="font-mono tabular-nums text-teal-300 font-medium">
                {formatMinutes(todayCompletedMinutes)} / {formatMinutes(dailyGoalMinutes)}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-300">
                {todayObjectCount} {todayObjectCount === 1 ? 'body' : 'bodies'}
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-600">
                ·
              </span>
              <span className="hidden sm:inline font-mono tabular-nums text-slate-300">
                {currentStreak}d streak
              </span>
              {todayGoals.length > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-amber-300">
                    {completedTodayGoals}/{todayGoals.length} goals
                  </span>
                </>
              )}
            </div>

            {selectedSession ? (
              <div className="pointer-events-auto inline-flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-slate-950/88 border border-teal-500/35 text-xs text-slate-200 max-w-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CelestialSwatch type={selectedSession.celestialType} size={22} skinId={skinId} />
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">{selectedSession.taskTitle}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {CELESTIAL_CATALOG[selectedSession.celestialType].name} ·{' '}
                      {selectedSession.tags.join(' · ')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono tabular-nums font-medium text-teal-300">
                    {formatMinutes(selectedSession.durationMinutes)}
                  </span>
                  <button
                    type="button"
                    aria-label="Clear selected object"
                    onClick={() => setSelectedSessionId(null)}
                    className="p-0.5 text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <p className="hidden sm:block text-[11px] text-slate-400/90 px-1">
                Drag planets to collide · Tap any weird alien for a goal-based roast or pep talk
              </p>
            )}
          </div>

          <div
            ref={skinMenuRef}
            className="pointer-events-auto flex flex-col items-end gap-2 shrink-0"
          >
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950/82 border border-slate-700/60">
              <button
                type="button"
                onClick={() => setGravityEnabled((g) => !g)}
                aria-pressed={gravityEnabled}
                title="Toggle Newtonian gravitational attraction between celestial objects"
                className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  gravityEnabled
                    ? 'bg-teal-500/20 text-teal-200 border border-teal-400/30'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <Orbit className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Gravity</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTrails((t) => !t)}
                aria-pressed={showTrails}
                title="Toggle glowing orbital trajectory trails"
                className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  showTrails
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Trails</span>
              </button>

              <button
                type="button"
                onClick={() => skyRef.current?.launchComet()}
                title="Launch a passing comet across your gravitational field"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Zap className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                <span>Comet</span>
              </button>

              <button
                type="button"
                onClick={() => skyRef.current?.triggerClash()}
                title="Fling celestial bodies toward each other to collide"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Flame className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>Clash</span>
              </button>

              <button
                type="button"
                onClick={() => skyRef.current?.triggerPulse()}
                title="Emit a gravitational pulse wave"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Radio className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                <span>Pulse</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!aliensEnabled) {
                    setAliensEnabled(true);
                  } else {
                    skyRef.current?.nudgeAlien();
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setAliensEnabled((v) => !v);
                }}
                title="Make an alien roast or hype your progress (right-click to toggle)"
                className={`inline-flex items-center gap-1.5 px-2 py-1.5 sm:px-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  aliensEnabled
                    ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-400/30 hover:bg-emerald-500/25'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                <span className="hidden sm:inline">Aliens</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSkinMenu((v) => !v)}
                aria-expanded={showSkinMenu}
                aria-haspopup="menu"
                aria-label="Choose celestial skin theme"
                title="Choose celestial skin theme"
                className={`inline-flex items-center gap-1.5 px-2 py-1.5 sm:px-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  showSkinMenu
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-200 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <span
                  className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                  style={{
                    background: `linear-gradient(135deg, ${getCelestialSkin(skinId).previewGradient[0]}, ${getCelestialSkin(skinId).previewGradient[1]})`,
                  }}
                  aria-hidden="true"
                />
                <Palette className="w-3.5 h-3.5 sm:hidden" aria-hidden="true" />
                <span className="hidden sm:inline">Skins</span>
              </button>

              <div className="hidden sm:block w-px h-4 bg-slate-700/70 mx-0.5" aria-hidden="true" />

              <button
                type="button"
                onClick={() => void timer.toggleFloatWindow()}
                aria-pressed={isFloating}
                title="Open moving floating timer window"
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isFloating
                    ? 'bg-white text-slate-950'
                    : 'text-slate-200 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <PictureInPicture2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isFloating ? 'Floating' : 'Float window'}</span>
              </button>
            </div>

            {showSkinMenu && (
              <div
                role="menu"
                aria-label="Celestial skin selector"
                className="w-64 rounded-xl bg-slate-950/95 border border-slate-700/80 shadow-2xl p-2 space-y-1"
              >
                <div className="px-2 py-1 text-[11px] font-medium text-slate-400">
                  Celestial Skins
                </div>
                {CELESTIAL_SKINS.map((skin) => {
                  const selected = skin.id === skinId;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        onChangeSkin(skin.id);
                        setShowSkinMenu(false);
                        onNotify(`Switched sky & objects to ${skin.name}`);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                        selected
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-5 h-5 rounded-md shrink-0 border border-white/20"
                          style={{
                            background: `linear-gradient(135deg, ${skin.previewGradient[0]}, ${skin.previewGradient[1]})`,
                          }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{skin.name}</p>
                          <p className="text-[10px] text-slate-400 truncate">{skin.subtitle}</p>
                        </div>
                      </div>
                      {selected && <Check className="w-3.5 h-3.5 text-teal-300 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Bottom-Center Floating Pomodoro Focus / Rest Command Bar */}
        <div className="absolute bottom-4 left-0 right-0 z-10 px-3 sm:px-6">
          <div
            aria-label="Focus session controls"
            className={`max-w-5xl mx-auto rounded-2xl border shadow-2xl p-3.5 sm:p-4 space-y-3 transition-colors ${
              isRest
                ? 'bg-[#120E28]/90 border-violet-500/40'
                : 'bg-slate-950/88 border-slate-700/60'
            }`}
          >
            {/* Row 1: Focus/Rest Switch + Pomodoro Presets + Projected Celestial */}
            <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
                {/* Focus / Rest Phase Toggle */}
                <div
                  role="tablist"
                  aria-label="Timer phase"
                  className="inline-flex items-center p-0.5 rounded-lg bg-slate-900/90 border border-slate-800"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isRest}
                    disabled={timer.timerState === 'running'}
                    onClick={() => timer.switchPhase('focus')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap disabled:opacity-50 ${
                      !isRest
                        ? 'bg-teal-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Focus
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isRest}
                    disabled={timer.timerState === 'running'}
                    onClick={() => timer.switchPhase('rest')}
                    className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap disabled:opacity-50 ${
                      isRest
                        ? 'bg-violet-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Coffee className="w-3 h-3" aria-hidden="true" />
                    <span>Rest</span>
                  </button>
                </div>

                {/* Mobile quick physics & float triggers on same row */}
                <div className="flex sm:hidden items-center gap-1">
                  <button
                    type="button"
                    onClick={() => skyRef.current?.launchComet()}
                    aria-label="Launch passing comet"
                    className="p-1.5 rounded-lg bg-slate-800/90 text-teal-300"
                  >
                    <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => skyRef.current?.triggerClash()}
                    aria-label="Trigger celestial collision clash"
                    className="p-1.5 rounded-lg bg-slate-800/90 text-amber-300"
                  >
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => skyRef.current?.triggerPulse()}
                    aria-label="Trigger gravity pulse"
                    className="p-1.5 rounded-lg bg-slate-800/90 text-sky-300"
                  >
                    <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void timer.toggleFloatWindow()}
                    aria-label="Float timer window"
                    className="p-1.5 rounded-lg bg-slate-800/90 text-slate-200"
                  >
                    <PictureInPicture2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* Pomodoro Focus/Rest Presets */}
                <div
                  role="group"
                  aria-label="Pomodoro presets"
                  className="flex flex-wrap items-center gap-1 w-full sm:w-auto"
                >
                  {POMODORO_PRESETS.map((preset) => {
                    const active =
                      timer.targetMinutes === preset.focusMinutes &&
                      timer.restMinutes === preset.restMinutes;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={timer.timerState !== 'idle'}
                        onClick={() => timer.selectPreset(preset.focusMinutes, preset.restMinutes)}
                        className={`px-2 py-1 text-[11px] sm:text-xs font-mono tabular-nums font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
                          active
                            ? isRest
                              ? 'bg-violet-400/20 text-violet-200 border-violet-400/50'
                              : 'bg-white text-slate-950 border-white'
                            : 'bg-slate-900/70 text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right metadata: Auto-rest + Projected celestial */}
              <div className="hidden sm:flex items-center gap-3 text-xs text-slate-300">
                <label className="hidden md:inline-flex items-center gap-1.5 cursor-pointer select-none text-[11px] text-slate-400 hover:text-slate-200">
                  <input
                    type="checkbox"
                    checked={timer.autoStartRest}
                    onChange={(e) => timer.setAutoStartRest(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 accent-teal-500"
                  />
                  <span>Auto {timer.restMinutes}m rest</span>
                </label>

                {!isRest ? (
                  <button
                    type="button"
                    onClick={timer.cycleCelestialVariant}
                    disabled={timer.availableCelestialVariants.length <= 1}
                    title={
                      timer.availableCelestialVariants.length > 1
                        ? 'Click to switch between celestial variants for this duration'
                        : projectedCelestial.subtitle
                    }
                    className={`inline-flex items-center gap-1.5 text-slate-300 rounded-lg px-2 py-1 transition-colors ${
                      timer.availableCelestialVariants.length > 1
                        ? 'hover:bg-slate-800/80 hover:text-white cursor-pointer'
                        : 'cursor-default'
                    }`}
                  >
                    <CelestialSwatch type={timer.projectedCelestialType} size={20} skinId={skinId} />
                    <span className="whitespace-nowrap">Earns {projectedCelestial.name}</span>
                    {timer.availableCelestialVariants.length > 1 && (
                      <RefreshCw className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                ) : (
                  <span className="text-violet-300 font-medium whitespace-nowrap">
                    {timer.restMinutes}m Pomodoro Rest
                  </span>
                )}
              </div>
            </div>

            {/* Row 2: Live Wall-Clock Countdown + Task Input + Primary Actions */}
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              {/* Countdown dial + clock */}
              <div className="flex items-center gap-3 shrink-0">
                <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
                    <circle
                      cx="24"
                      cy="24"
                      r={miniRingR}
                      fill="none"
                      stroke="#1E293B"
                      strokeWidth="3.2"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r={miniRingR}
                      fill="none"
                      stroke={
                        isRest
                          ? '#A78BFA'
                          : timer.timerState === 'running'
                          ? '#2DD4BF'
                          : '#64748B'
                      }
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeDasharray={miniRingCirc}
                      strokeDashoffset={miniRingOffset}
                      className="transition-[stroke-dashoffset] duration-300"
                    />
                  </svg>
                  <span className="absolute font-mono text-[10px] text-slate-400">
                    {Math.round(timer.progressRatio * 100)}%
                  </span>
                </div>

                <div>
                  <span
                    data-testid="timer-display"
                    className="block font-mono tabular-nums text-3xl font-semibold tracking-tight text-white leading-none"
                  >
                    {formatClock(timer.remainingSeconds)}
                  </span>
                  <span className="block text-[11px] text-slate-400 mt-1">
                    {isRest
                      ? timer.timerState === 'running'
                        ? 'Resting · step away & breathe'
                        : `${timer.restMinutes}m break`
                      : timer.timerState === 'running'
                      ? 'Focusing'
                      : timer.timerState === 'paused'
                      ? 'Paused'
                      : `${timer.targetMinutes}m focus / ${timer.restMinutes}m rest`}
                  </span>
                </div>
              </div>

              {/* Task Input (or serene rest message) */}
              <div className="flex-1 min-w-0">
                {!isRest ? (
                  <div className="space-y-1.5">
                    <label htmlFor="focus-task-title" className="sr-only">
                      Current task
                    </label>
                    <input
                      ref={taskInputRef}
                      id="focus-task-title"
                      type="text"
                      maxLength={MAX_TASK_TITLE_LENGTH}
                      value={timer.taskTitle}
                      onChange={(e) => timer.setTaskTitle(e.target.value)}
                      placeholder="What are you focusing on?"
                      className="w-full px-3.5 py-2.5 text-sm text-white bg-slate-900/90 border border-slate-700/80 rounded-xl placeholder:text-slate-400 focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20 transition-colors"
                    />
                  </div>
                ) : (
                  <div className="px-3.5 py-2.5 rounded-xl bg-violet-950/50 border border-violet-700/40 text-xs text-violet-200 flex items-center justify-between gap-3">
                    <span>Rest your eyes, stretch, and hydrate before your next focus orbit.</span>
                  </div>
                )}
              </div>

              {/* Primary Timer Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                {timer.timerState === 'idle' && (
                  <>
                    <button
                      type="button"
                      onClick={timer.startTimer}
                      className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                        isRest
                          ? 'bg-violet-400 text-slate-950 hover:bg-violet-300'
                          : 'bg-white text-slate-950 hover:bg-slate-100'
                      }`}
                    >
                      <Play className="w-4 h-4" aria-hidden="true" />
                      <span>{isRest ? 'Start rest' : 'Start focus'}</span>
                    </button>
                    {!isRest && (
                      <button
                        type="button"
                        onClick={() => timer.startRestNow()}
                        title={`Start a ${timer.restMinutes}m rest session right now`}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-violet-200 bg-violet-950/60 border border-violet-700/50 rounded-xl hover:bg-violet-900/70 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{timer.restMinutes}m rest</span>
                      </button>
                    )}
                  </>
                )}

                {timer.timerState === 'running' && (
                  <>
                    <button
                      type="button"
                      onClick={timer.pauseTimer}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-950 bg-white rounded-xl hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Pause className="w-4 h-4" aria-hidden="true" />
                      <span>Pause</span>
                    </button>
                    {isRest ? (
                      <button
                        type="button"
                        onClick={timer.skipRest}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-violet-200 bg-violet-950/70 border border-violet-700/60 rounded-xl hover:bg-violet-900/80 transition-colors whitespace-nowrap shrink-0"
                      >
                        <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Skip rest</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void timer.finishActiveSession('completed')}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-teal-200 bg-teal-950/80 border border-teal-700/70 rounded-xl hover:bg-teal-900/80 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Finish &amp; illuminate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void timer.finishActiveSession('abandoned')}
                          aria-label="Abandon session"
                          title="Abandon session"
                          className="p-2.5 text-slate-400 hover:text-red-400 rounded-xl hover:bg-slate-800/70 transition-colors shrink-0"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </>
                )}

                {timer.timerState === 'paused' && (
                  <>
                    <button
                      type="button"
                      onClick={timer.resumeTimer}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-950 bg-white rounded-xl hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Play className="w-4 h-4" aria-hidden="true" />
                      <span>Resume</span>
                    </button>
                    {isRest ? (
                      <button
                        type="button"
                        onClick={timer.skipRest}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-violet-200 bg-violet-950/70 border border-violet-700/60 rounded-xl hover:bg-violet-900/80 transition-colors whitespace-nowrap shrink-0"
                      >
                        <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Skip rest</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void timer.finishActiveSession('completed')}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-teal-200 bg-teal-950/80 border border-teal-700/70 rounded-xl hover:bg-teal-900/80 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Finish</span>
                        </button>
                        <button
                          type="button"
                          onClick={timer.resetTimer}
                          aria-label="Reset timer"
                          title="Reset timer"
                          className="p-2.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800/70 transition-colors shrink-0"
                        >
                          <RotateCcw className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Row 3: Compact Tag Picker + Inline Add Tag (hidden during Rest) */}
            {!isRest && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center gap-1.5">
                  {tags.map((tag) => {
                    const active = timer.selectedTags.some(
                      (t) => t.toLowerCase() === tag.name.toLowerCase()
                    );
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => timer.toggleTag(tag.name)}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-teal-500/20 text-teal-200 border-teal-400/50'
                            : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: active ? '#5EEAD4' : tag.color }}
                          aria-hidden="true"
                        />
                        <span>{tag.name}</span>
                      </button>
                    );
                  })}

                  {showTagEditor ? (
                    <div className="inline-flex items-center gap-1">
                      <input
                        type="text"
                        aria-label="New tag name"
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleCreateInlineTag();
                          } else if (e.key === 'Escape') {
                            setShowTagEditor(false);
                          }
                        }}
                        maxLength={32}
                        placeholder="Tag name..."
                        className="w-28 px-2 py-1 text-xs text-white bg-slate-900 border border-slate-700 rounded-md focus:outline-none focus:border-teal-400"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCreateInlineTag()}
                        className="px-2 py-1 text-xs font-medium text-slate-950 bg-teal-400 rounded-md hover:bg-teal-300"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowTagEditor(true)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-400 hover:text-white rounded-md border border-dashed border-slate-700 hover:border-slate-500 transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>New tag</span>
                    </button>
                  )}
                </div>

                {timer.formError && (
                  <p role="alert" className="text-xs font-medium text-red-400">
                    {timer.formError}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* BELOW-THE-SKY WORKSPACE DECK */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        {/* 2-Column Productivity Deck: My Daily Goals + Live Google Tasks */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-6 flex flex-col [&>section]:flex-1">
            <DailyGoalsPanel
              dailyGoals={dailyGoals}
              todayCompletedMinutes={todayCompletedMinutes}
              dailyGoalMinutes={dailyGoalMinutes}
              onUpdateDailyGoalMinutes={onUpdateDailyGoal}
              onAddDailyGoal={onAddDailyGoal}
              onToggleDailyGoal={onToggleDailyGoal}
              onDeleteDailyGoal={onDeleteDailyGoal}
              onPickGoalForFocus={handleLoadTaskIntoTimer}
            />
          </div>

          <div className="lg:col-span-6 flex flex-col [&>section]:flex-1">
            <GoogleTasksPanel
              accessToken={googleAccessToken}
              tasksState={googleTasks}
              signingIn={signingIn}
              authErrorDetails={authErrorDetails}
              onConnectGoogle={onConnectGoogle}
              onOpenTasksTab={onOpenTasksTab}
              onPickTaskForFocus={handleLoadTaskIntoTimer}
            />
          </div>
        </div>

        {/* Today's Log + Quick Past Task Logger */}
        <section
          aria-label="Today's sessions"
          className="bg-white dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Log
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {todaySessions.length} {todaySessions.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowQuickLog((v) => !v);
                setQuickError(null);
              }}
              aria-expanded={showQuickLog}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showQuickLog ? 'Close past task form' : 'Log past task'}</span>
            </button>
          </div>

          {/* Expandable Log Past Task Form */}
          {showQuickLog && (
            <form
              onSubmit={(e) => void handleQuickLogSubmit(e)}
              className="px-6 py-4 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-6 space-y-1">
                  <label
                    htmlFor="quick-task-title"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Task name
                  </label>
                  <input
                    id="quick-task-title"
                    type="text"
                    maxLength={MAX_TASK_TITLE_LENGTH}
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    placeholder="What did you complete earlier?"
                    className="w-full px-3 py-2 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label
                    htmlFor="quick-duration"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Minutes
                  </label>
                  <input
                    id="quick-duration"
                    type="number"
                    min={1}
                    max={480}
                    value={quickMinutes}
                    onChange={(e) => setQuickMinutes(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-500"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <label
                    htmlFor="quick-date"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Date
                  </label>
                  <input
                    id="quick-date"
                    type="date"
                    max={todayKey}
                    value={quickDateKey}
                    onChange={(e) => setQuickDateKey(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_LOG_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        setQuickMinutes(mins);
                        setQuickVariant(undefined);
                      }}
                      className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors ${
                        quickMinutes === mins
                          ? 'bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 border-slate-900 dark:border-teal-500'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {mins >= 120 && mins % 60 === 0 ? `${mins / 60}h` : `${mins}m`}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Log &amp; add to sky</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Body:
                </span>
                {quickVariants.map((variant) => {
                  const active = quickCelestialType === variant;
                  return (
                    <button
                      key={variant}
                      type="button"
                      onClick={() => setQuickVariant(variant)}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 text-xs rounded-md border transition-colors ${
                        active
                          ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-500 text-teal-800 dark:text-teal-200'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      <CelestialSwatch type={variant} size={18} skinId={skinId} />
                      <span>{CELESTIAL_CATALOG[variant].name}</span>
                    </button>
                  );
                })}
              </div>
              {quickError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {quickError}
                </p>
              )}
            </form>
          )}

          {todaySessions.length === 0 ? (
            <div className="px-6 py-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No sessions logged today yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Start a focus block in the sky above or log a completed task to populate your cosmos.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile stacked card list */}
              <ul className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
                {todaySessions.map((session) => {
                  const celestial = CELESTIAL_CATALOG[session.celestialType];
                  const isSelected = selectedSessionId === session.id;
                  return (
                    <li
                      key={session.id}
                      onClick={() => setSelectedSessionId(session.id)}
                      className={`px-4 py-3 flex items-start justify-between gap-3 transition-colors ${
                        isSelected
                          ? 'bg-slate-50 dark:bg-slate-800/60'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {session.taskTitle}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <CelestialSwatch type={session.celestialType} size={16} skinId={skinId} />
                          <span>{celestial.name}</span>
                          {session.tags.length > 0 && <span aria-hidden="true">·</span>}
                          {session.tags.map((tag, idx) => (
                            <React.Fragment key={tag}>
                              {idx > 0 && <span aria-hidden="true">/</span>}
                              <span>{tag}</span>
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <span className="block font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-slate-100">
                            {formatMinutes(session.durationMinutes)}
                          </span>
                          <span className="block font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
                            {formatTimeOfDay(session.startedAtMs)}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete session ${session.taskTitle}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void onDeleteSession(session.id);
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Desktop table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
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
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                    {todaySessions.map((session) => {
                      const celestial = CELESTIAL_CATALOG[session.celestialType];
                      const isSelected = selectedSessionId === session.id;
                      return (
                        <tr
                          key={session.id}
                          onClick={() => setSelectedSessionId(session.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-slate-50 dark:bg-slate-800/60'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-3 px-6 font-medium text-slate-900 dark:text-slate-100 max-w-xs truncate">
                            {session.taskTitle}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {session.tags.map((tag, idx) => (
                              <React.Fragment key={tag}>
                                {idx > 0 && (
                                  <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-600">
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
                            <span className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                              <CelestialSwatch type={session.celestialType} size={20} skinId={skinId} />
                              <span>{celestial.name}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatTimeOfDay(session.startedAtMs)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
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
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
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
            </>
          )}
        </section>
      </div>
    </div>
  );
};
