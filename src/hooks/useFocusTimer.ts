import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CelestialType,
  FocusSession,
  FocusTag,
  PomodoroPreset,
  SessionDraftInput,
  TimerPhase,
} from '../types/focus';
import {
  CELESTIAL_CATALOG,
  computeElapsedMinutes,
  computeRemainingSeconds,
  determineCelestialType,
  formatClock,
  formatDateKey,
  formatMinutes,
  getCelestialVariantsForDuration,
  MAX_TAGS_PER_SESSION,
  resolvePreferredCelestialType,
} from '../utils/focusEngine';

export type TimerState = 'idle' | 'running' | 'paused';
export type FloatMode = 'closed' | 'doc-pip' | 'video-pip' | 'in-app';

export const POMODORO_PRESETS: readonly PomodoroPreset[] = [
  { id: '15-3', label: '15 / 3', focusMinutes: 15, restMinutes: 3 },
  { id: '25-5', label: '25 / 5', focusMinutes: 25, restMinutes: 5 },
  { id: '45-10', label: '45 / 10', focusMinutes: 45, restMinutes: 10 },
  { id: '50-10', label: '50 / 10', focusMinutes: 50, restMinutes: 10 },
  { id: '90-20', label: '90 / 20', focusMinutes: 90, restMinutes: 20 },
  { id: '120-25', label: '2h / 25', focusMinutes: 120, restMinutes: 25 },
  { id: '180-30', label: '3h / 30', focusMinutes: 180, restMinutes: 30 },
];

interface DocumentPictureInPictureApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  window?: Window | null;
}

interface WindowWithDocPiP extends Window {
  documentPictureInPicture?: DocumentPictureInPictureApi;
}

interface UseFocusTimerOptions {
  tags: FocusTag[];
  onLogSession: (
    draft: SessionDraftInput
  ) => Promise<{ ok: true; session: FocusSession } | { ok: false; error: string }>;
  onNotify: (message: string) => void;
}

export interface FocusTimerController {
  taskTitle: string;
  setTaskTitle: (value: string) => void;
  selectedTags: string[];
  setSelectedTags: React.Dispatch<React.SetStateAction<string[]>>;
  toggleTag: (tagName: string) => void;
  phase: TimerPhase;
  targetMinutes: number;
  restMinutes: number;
  autoStartRest: boolean;
  setAutoStartRest: (value: boolean) => void;
  remainingSeconds: number;
  timerState: TimerState;
  progressRatio: number;
  projectedCelestialType: CelestialType;
  availableCelestialVariants: readonly CelestialType[];
  cycleCelestialVariant: () => void;
  setPreferredCelestialType: (next: CelestialType | undefined) => void;
  formError: string | null;
  setFormError: (msg: string | null) => void;
  lastLoggedSessionId: string | null;
  setLastLoggedSessionId: (id: string | null) => void;
  selectPreset: (focusMinutes: number, restMinutes?: number) => void;
  switchPhase: (nextPhase: TimerPhase) => void;
  startTimer: () => void;
  startRestNow: (minutes?: number) => void;
  skipRest: () => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  resetTimer: () => void;
  finishActiveSession: (status: 'completed' | 'abandoned') => Promise<void>;
  floatMode: FloatMode;
  pipWindow: Window | null;
  toggleFloatWindow: () => Promise<void>;
  openDesktopPiP: () => Promise<void>;
  closeFloatWindow: () => void;
}

function playGentleChime(kind: 'focus-done' | 'rest-done'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = kind === 'focus-done' ? [523.25, 659.25, 783.99] : [659.25, 523.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.06, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

function copyStylesToWindow(targetWin: Window) {
  const head = targetWin.document.head;
  Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).forEach((node) => {
    head.appendChild(node.cloneNode(true));
  });
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      if (!sheet.href && sheet.ownerNode instanceof HTMLStyleElement && sheet.ownerNode.textContent) {
        return;
      }
      if (!sheet.href && sheet.cssRules) {
        const styleEl = targetWin.document.createElement('style');
        styleEl.textContent = Array.from(sheet.cssRules)
          .map((rule) => rule.cssText)
          .join('\n');
        head.appendChild(styleEl);
      }
    } catch {
      // Ignore cross-origin sheets already referenced via <link>
    }
  });
}

function drawPiPCanvasFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: {
    phase: TimerPhase;
    remainingSeconds: number;
    phaseTotalMinutes: number;
    timerState: TimerState;
    taskTitle: string;
    celestialType: CelestialType;
    nowMs: number;
  }
) {
  const isRest = state.phase === 'rest';
  const bg = ctx.createRadialGradient(
    width * 0.3,
    height * 0.25,
    10,
    width * 0.5,
    height * 0.5,
    width * 0.85
  );
  bg.addColorStop(0, isRest ? '#1F1B46' : '#172546');
  bg.addColorStop(0.6, isRest ? '#13112E' : '#0E172E');
  bg.addColorStop(1, '#080D1B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const t = state.nowMs / 1000;
  const stars = [
    [0.12, 0.18, 1.3],
    [0.24, 0.12, 1.0],
    [0.42, 0.15, 1.4],
    [0.72, 0.14, 1.2],
    [0.88, 0.22, 1.5],
    [0.14, 0.82, 1.1],
    [0.84, 0.78, 1.3],
    [0.62, 0.86, 1.0],
  ];
  for (let i = 0; i < stars.length; i += 1) {
    const [sx, sy, sr] = stars[i];
    const alpha = 0.28 + 0.52 * (0.5 + 0.5 * Math.sin(t * (1.2 + i * 0.23) + i * 1.7));
    ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx * width, sy * height, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const cx = 92;
  const cy = height / 2;
  const radius = 52;
  const totalSec = Math.max(1, state.phaseTotalMinutes * 60);
  const progress =
    state.timerState === 'idle'
      ? 0
      : Math.min(1, Math.max(0, (totalSec - state.remainingSeconds) / totalSec));

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  const meta = CELESTIAL_CATALOG[state.celestialType];
  ctx.strokeStyle = isRest
    ? '#A78BFA'
    : state.timerState === 'running'
    ? '#2DD4BF'
    : '#94A3B8';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
  ctx.stroke();

  const floatY = Math.sin(t * 1.6) * 3;
  const primaryCol = isRest ? '#C4B5FD' : meta.primaryColor;
  const glowCol = isRest ? 'rgba(167, 139, 250, 0.48)' : meta.glowColor;
  const orbGlow = ctx.createRadialGradient(cx, cy + floatY, 4, cx, cy + floatY, 34);
  orbGlow.addColorStop(0, primaryCol);
  orbGlow.addColorStop(0.55, glowCol);
  orbGlow.addColorStop(1, 'rgba(8, 13, 27, 0)');
  ctx.fillStyle = orbGlow;
  ctx.beginPath();
  ctx.arc(cx, cy + floatY, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy + floatY);
  ctx.rotate(t * 0.45);
  ctx.strokeStyle = primaryCol;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = !isRest && state.celestialType === 'wormhole' ? '#020617' : primaryCol;
  ctx.beginPath();
  ctx.arc(cx, cy + floatY, 13, 0, Math.PI * 2);
  ctx.fill();

  const textX = 166;
  ctx.fillStyle = isRest ? '#C4B5FD' : '#94A3B8';
  ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
  const statusLabel = isRest
    ? state.timerState === 'paused'
      ? 'REST PAUSED'
      : 'RESTING'
    : state.timerState === 'running'
    ? 'FOCUSING'
    : state.timerState === 'paused'
    ? 'PAUSED'
    : 'READY';
  ctx.fillText(`CAIRN · ${statusLabel}`, textX, 68);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 44px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(formatClock(state.remainingSeconds), textX, 120);

  const label = isRest
    ? 'Step away, stretch & breathe'
    : state.taskTitle.trim() || `${meta.name} (${state.phaseTotalMinutes}m)`;
  const truncated = label.length > 25 ? `${label.slice(0, 24)}…` : label;
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 13px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(truncated, textX, 150);

  ctx.fillStyle = isRest ? '#C4B5FD' : '#5EEAD4';
  ctx.font = '500 11px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(isRest ? 'Pomodoro Rest' : meta.name, textX, 174);
}

export function useFocusTimer({
  tags,
  onLogSession,
  onNotify,
}: UseFocusTimerOptions): FocusTimerController {
  // Default to 50/10 Pomodoro per user request
  const [phase, setPhase] = useState<TimerPhase>('focus');
  const [targetMinutes, setTargetMinutes] = useState<number>(50);
  const [restMinutes, setRestMinutes] = useState<number>(10);
  const [autoStartRest, setAutoStartRest] = useState<boolean>(true);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(50 * 60);
  const [timerState, setTimerState] = useState<TimerState>('idle');

  const [taskTitle, setTaskTitleState] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(() =>
    tags.length > 0 ? [tags[0].name] : ['Deep Work']
  );
  const [preferredCelestialType, setPreferredCelestialType] = useState<CelestialType | undefined>(
    undefined
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [lastLoggedSessionId, setLastLoggedSessionId] = useState<string | null>(null);

  const [floatMode, setFloatMode] = useState<FloatMode>('closed');
  const [pipWindow, setPipWindow] = useState<Window | null>(null);

  // Wall-clock deadline refs — immune to background setInterval throttling
  const endAtMsRef = useRef<number | null>(null);
  const pausedRemainingMsRef = useRef<number>(50 * 60 * 1000);
  const sessionStartedAtRef = useRef<number | null>(null);
  const completingRef = useRef<boolean>(false);
  const originalTitleRef = useRef<string>(
    typeof document !== 'undefined' ? document.title : 'Cairn'
  );

  const videoPipRef = useRef<{
    canvas: HTMLCanvasElement;
    video: HTMLVideoElement;
    intervalId: number;
    stream: MediaStream;
  } | null>(null);

  const latestRef = useRef({
    taskTitle,
    selectedTags,
    phase,
    targetMinutes,
    restMinutes,
    autoStartRest,
    remainingSeconds,
    timerState,
    preferredCelestialType,
    onLogSession,
    onNotify,
  });
  latestRef.current = {
    taskTitle,
    selectedTags,
    phase,
    targetMinutes,
    restMinutes,
    autoStartRest,
    remainingSeconds,
    timerState,
    preferredCelestialType,
    onLogSession,
    onNotify,
  };

  const setTaskTitle = useCallback((value: string) => {
    setTaskTitleState(value);
    setFormError(null);
  }, []);

  const toggleTag = useCallback((tagName: string) => {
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
  }, []);

  const selectPreset = useCallback((focusMins: number, nextRestMins?: number) => {
    if (latestRef.current.timerState !== 'idle') return;
    const matched = POMODORO_PRESETS.find((p) => p.focusMinutes === focusMins);
    const resolvedRest = nextRestMins ?? matched?.restMinutes ?? Math.max(3, Math.round(focusMins / 5));
    setTargetMinutes(focusMins);
    setRestMinutes(resolvedRest);
    const activeMins = latestRef.current.phase === 'rest' ? resolvedRest : focusMins;
    setRemainingSeconds(activeMins * 60);
    pausedRemainingMsRef.current = activeMins * 60 * 1000;
  }, []);

  const switchPhase = useCallback((nextPhase: TimerPhase) => {
    if (latestRef.current.timerState === 'running') return;
    setFormError(null);
    setPhase(nextPhase);
    const mins =
      nextPhase === 'rest' ? latestRef.current.restMinutes : latestRef.current.targetMinutes;
    endAtMsRef.current = null;
    pausedRemainingMsRef.current = mins * 60 * 1000;
    sessionStartedAtRef.current = null;
    setTimerState('idle');
    setRemainingSeconds(mins * 60);
  }, []);

  const startRestNow = useCallback((customMinutes?: number) => {
    setFormError(null);
    const mins = Math.max(1, Math.min(60, customMinutes ?? latestRef.current.restMinutes));
    const totalMs = mins * 60 * 1000;
    const now = Date.now();
    setPhase('rest');
    if (customMinutes !== undefined) {
      setRestMinutes(mins);
    }
    sessionStartedAtRef.current = now;
    pausedRemainingMsRef.current = totalMs;
    endAtMsRef.current = now + totalMs;
    setRemainingSeconds(mins * 60);
    setTimerState('running');
  }, []);

  const skipRest = useCallback(() => {
    const focusMins = latestRef.current.targetMinutes;
    endAtMsRef.current = null;
    pausedRemainingMsRef.current = focusMins * 60 * 1000;
    sessionStartedAtRef.current = null;
    setPhase('focus');
    setTimerState('idle');
    setRemainingSeconds(focusMins * 60);
  }, []);

  const completeRestNaturally = useCallback(() => {
    if (completingRef.current) return;
    completingRef.current = true;
    try {
      const focusMins = latestRef.current.targetMinutes;
      playGentleChime('rest-done');
      endAtMsRef.current = null;
      pausedRemainingMsRef.current = focusMins * 60 * 1000;
      sessionStartedAtRef.current = null;
      setPhase('focus');
      setTimerState('idle');
      setRemainingSeconds(focusMins * 60);
      latestRef.current.onNotify('Rest complete — ready for your next focus block');
    } finally {
      completingRef.current = false;
    }
  }, []);

  const finishActiveSession = useCallback(async (status: 'completed' | 'abandoned') => {
    if (latestRef.current.phase === 'rest') {
      skipRest();
      return;
    }
    if (completingRef.current) return;
    completingRef.current = true;
    try {
      const {
        taskTitle: title,
        selectedTags: activeTags,
        targetMinutes: target,
        restMinutes: restMins,
        autoStartRest: shouldAutoRest,
        onLogSession: logSession,
        onNotify: notify,
      } = latestRef.current;

      const liveRemaining =
        endAtMsRef.current !== null
          ? computeRemainingSeconds(endAtMsRef.current, Date.now())
          : Math.ceil(pausedRemainingMsRef.current / 1000);

      const completedNaturally = status === 'completed' && liveRemaining <= 0;
      const elapsedMins = computeElapsedMinutes(target, liveRemaining, completedNaturally);

      const result = await logSession({
        taskTitle: title,
        tags: activeTags,
        durationMinutes: elapsedMins,
        targetMinutes: target,
        status,
        dateKey: formatDateKey(new Date()),
        startedAtMs: sessionStartedAtRef.current || Date.now(),
        preferredCelestialType: latestRef.current.preferredCelestialType,
      });

      if (result.ok) {
        setTaskTitleState('');
        setLastLoggedSessionId(result.session.id);
        const skyName = CELESTIAL_CATALOG[result.session.celestialType].name;

        if (status === 'completed' && shouldAutoRest) {
          // Smooth Pomodoro handoff into paired Rest session
          playGentleChime('focus-done');
          const restMs = restMins * 60 * 1000;
          const now = Date.now();
          setPhase('rest');
          sessionStartedAtRef.current = now;
          pausedRemainingMsRef.current = restMs;
          endAtMsRef.current = now + restMs;
          setRemainingSeconds(restMins * 60);
          setTimerState('running');
          notify(
            `Added ${skyName} (${formatMinutes(result.session.durationMinutes)}) · ${restMins}m rest started`
          );
        } else {
          endAtMsRef.current = null;
          pausedRemainingMsRef.current = target * 60 * 1000;
          sessionStartedAtRef.current = null;
          setPhase('focus');
          setTimerState('idle');
          setRemainingSeconds(target * 60);
          notify(
            status === 'completed'
              ? `Added ${skyName} to your sky (${formatMinutes(result.session.durationMinutes)})`
              : `Logged unfinished session (${formatMinutes(result.session.durationMinutes)})`
          );
        }
      } else {
        setFormError(result.error);
      }
    } finally {
      completingRef.current = false;
    }
  }, [skipRest]);

  const startTimer = useCallback(() => {
    setFormError(null);
    const {
      taskTitle: title,
      selectedTags: activeTags,
      phase: curPhase,
      targetMinutes: target,
      restMinutes: restMins,
      timerState: state,
    } = latestRef.current;

    if (curPhase === 'focus') {
      if (!title.trim()) {
        setFormError('Enter what you are focusing on before starting the timer.');
        return;
      }
      if (activeTags.length === 0) {
        setFormError('Select or add at least one tag for this task.');
        return;
      }
    }

    const activeMins = curPhase === 'rest' ? restMins : target;
    const now = Date.now();
    if (state === 'idle') {
      const totalMs = activeMins * 60 * 1000;
      sessionStartedAtRef.current = now;
      pausedRemainingMsRef.current = totalMs;
      endAtMsRef.current = now + totalMs;
      setRemainingSeconds(activeMins * 60);
    } else if (state === 'paused') {
      endAtMsRef.current = now + Math.max(1000, pausedRemainingMsRef.current);
    }
    setTimerState('running');
  }, []);

  const pauseTimer = useCallback(() => {
    if (latestRef.current.timerState !== 'running') return;
    const now = Date.now();
    const remainingMs =
      endAtMsRef.current !== null
        ? Math.max(0, endAtMsRef.current - now)
        : latestRef.current.remainingSeconds * 1000;
    pausedRemainingMsRef.current = remainingMs;
    endAtMsRef.current = null;
    setRemainingSeconds(Math.ceil(remainingMs / 1000));
    setTimerState('paused');
  }, []);

  const resumeTimer = useCallback(() => {
    if (latestRef.current.timerState !== 'paused') return;
    const now = Date.now();
    const msLeft = Math.max(1000, pausedRemainingMsRef.current);
    endAtMsRef.current = now + msLeft;
    setRemainingSeconds(Math.ceil(msLeft / 1000));
    setTimerState('running');
  }, []);

  const resetTimer = useCallback(() => {
    const mins =
      latestRef.current.phase === 'rest'
        ? latestRef.current.restMinutes
        : latestRef.current.targetMinutes;
    endAtMsRef.current = null;
    pausedRemainingMsRef.current = mins * 60 * 1000;
    sessionStartedAtRef.current = null;
    setTimerState('idle');
    setRemainingSeconds(mins * 60);
  }, []);

  // Wall-clock tick loop + visibility/focus resync
  useEffect(() => {
    if (timerState !== 'running') return;

    const syncWallClock = () => {
      if (endAtMsRef.current === null) return;
      const secs = computeRemainingSeconds(endAtMsRef.current, Date.now());
      setRemainingSeconds(secs);
      if (secs <= 0 && !completingRef.current) {
        if (latestRef.current.phase === 'rest') {
          completeRestNaturally();
        } else {
          void finishActiveSession('completed');
        }
      }
    };

    syncWallClock();
    const intervalId = window.setInterval(syncWallClock, 250);
    const handleVisibility = () => {
      syncWallClock();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);
    window.addEventListener('pageshow', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
      window.removeEventListener('pageshow', handleVisibility);
    };
  }, [timerState, finishActiveSession, completeRestNaturally]);

  // Keep browser tab title synced to live wall-clock countdown
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (timerState === 'running') {
      if (phase === 'rest') {
        document.title = `Rest ${formatClock(remainingSeconds)} · Cairn`;
      } else {
        const label = taskTitle.trim() ? `${taskTitle.trim().slice(0, 26)} · ` : '';
        document.title = `${formatClock(remainingSeconds)} · ${label}Cairn`;
      }
    } else if (timerState === 'paused') {
      document.title = `Paused ${formatClock(remainingSeconds)} · Cairn`;
    } else {
      document.title = originalTitleRef.current;
    }
  }, [timerState, remainingSeconds, taskTitle, phase]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.title = originalTitleRef.current;
      }
    };
  }, []);

  const cleanupVideoPiP = useCallback(() => {
    const resources = videoPipRef.current;
    if (!resources) return;
    window.clearInterval(resources.intervalId);
    resources.stream.getTracks().forEach((t) => t.stop());
    if (document.pictureInPictureElement === resources.video) {
      document.exitPictureInPicture().catch(() => {});
    }
    resources.video.remove();
    videoPipRef.current = null;
  }, []);

  const closeFloatWindow = useCallback(() => {
    if (pipWindow && !pipWindow.closed) {
      try {
        pipWindow.close();
      } catch {
        // ignore
      }
    }
    setPipWindow(null);
    cleanupVideoPiP();
    setFloatMode('closed');
  }, [pipWindow, cleanupVideoPiP]);

  useEffect(() => {
    return () => {
      if (pipWindow && !pipWindow.closed) {
        try {
          pipWindow.close();
        } catch {
          // ignore
        }
      }
      cleanupVideoPiP();
    };
  }, [pipWindow, cleanupVideoPiP]);

  const openDesktopPiP = useCallback(async () => {
    const docPiP = (window as WindowWithDocPiP).documentPictureInPicture;
    if (docPiP && typeof docPiP.requestWindow === 'function') {
      try {
        const win = await docPiP.requestWindow({ width: 320, height: 240 });
        win.document.title = 'Cairn Mini';
        copyStylesToWindow(win);
        win.document.documentElement.classList.add('dark');
        win.document.body.className = 'bg-[#0B1120] text-white m-0 overflow-hidden antialiased';
        win.addEventListener('pagehide', () => {
          setPipWindow(null);
          setFloatMode((prev) => (prev === 'doc-pip' ? 'closed' : prev));
        });
        setPipWindow(win);
        setFloatMode('doc-pip');
        return;
      } catch {
        // Fall through to Tier 2
      }
    }

    if (
      typeof document !== 'undefined' &&
      'pictureInPictureEnabled' in document &&
      document.pictureInPictureEnabled &&
      typeof HTMLCanvasElement !== 'undefined' &&
      typeof HTMLCanvasElement.prototype.captureStream === 'function'
    ) {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 360;
        canvas.height = 216;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const drawNow = () => {
            const cur = latestRef.current;
            const liveSec =
              cur.timerState === 'running' && endAtMsRef.current !== null
                ? computeRemainingSeconds(endAtMsRef.current, Date.now())
                : cur.remainingSeconds;
            drawPiPCanvasFrame(ctx, canvas.width, canvas.height, {
              phase: cur.phase,
              remainingSeconds: liveSec,
              phaseTotalMinutes: cur.phase === 'rest' ? cur.restMinutes : cur.targetMinutes,
              timerState: cur.timerState,
              taskTitle: cur.taskTitle,
              celestialType: determineCelestialType(cur.targetMinutes, 'completed'),
              nowMs: Date.now(),
            });
          };

          drawNow();
          const stream = canvas.captureStream(15);
          const video = document.createElement('video');
          video.muted = true;
          video.playsInline = true;
          video.srcObject = stream;
          video.style.position = 'fixed';
          video.style.width = '1px';
          video.style.height = '1px';
          video.style.opacity = '0';
          video.style.pointerEvents = 'none';
          document.body.appendChild(video);

          await video.play();
          await video.requestPictureInPicture();

          const intervalId = window.setInterval(drawNow, 150);
          videoPipRef.current = { canvas, video, intervalId, stream };

          video.addEventListener(
            'leavepictureinpicture',
            () => {
              cleanupVideoPiP();
              setFloatMode((prev) => (prev === 'video-pip' ? 'closed' : prev));
            },
            { once: true }
          );

          setFloatMode('video-pip');
          return;
        }
      } catch {
        cleanupVideoPiP();
      }
    }

    latestRef.current.onNotify('Using movable floating patrol window');
    setFloatMode('in-app');
  }, [cleanupVideoPiP]);

  const toggleFloatWindow = useCallback(async () => {
    if (floatMode !== 'closed') {
      closeFloatWindow();
      return;
    }
    setFloatMode('in-app');
  }, [floatMode, closeFloatWindow]);

  const activeTotalSec = Math.max(1, (phase === 'rest' ? restMinutes : targetMinutes) * 60);
  const progressRatio = useMemo(
    () =>
      timerState === 'idle'
        ? 0
        : Math.min(1, Math.max(0, (activeTotalSec - remainingSeconds) / activeTotalSec)),
    [timerState, activeTotalSec, remainingSeconds]
  );

  const availableCelestialVariants = useMemo(
    () => getCelestialVariantsForDuration(targetMinutes),
    [targetMinutes]
  );

  const projectedCelestialType = useMemo(
    () =>
      resolvePreferredCelestialType(
        targetMinutes,
        'completed',
        preferredCelestialType
      ),
    [targetMinutes, preferredCelestialType]
  );

  const cycleCelestialVariant = useCallback(() => {
    const variants = getCelestialVariantsForDuration(latestRef.current.targetMinutes);
    if (variants.length <= 1) return;
    setPreferredCelestialType((prev) => {
      const current = prev && variants.includes(prev) ? prev : variants[0];
      const nextIdx = (variants.indexOf(current) + 1) % variants.length;
      return variants[nextIdx];
    });
  }, []);

  return {
    taskTitle,
    setTaskTitle,
    selectedTags,
    setSelectedTags,
    toggleTag,
    phase,
    targetMinutes,
    restMinutes,
    autoStartRest,
    setAutoStartRest,
    remainingSeconds,
    timerState,
    progressRatio,
    projectedCelestialType,
    availableCelestialVariants,
    cycleCelestialVariant,
    setPreferredCelestialType,
    formError,
    setFormError,
    lastLoggedSessionId,
    setLastLoggedSessionId,
    selectPreset,
    switchPhase,
    startTimer,
    startRestNow,
    skipRest,
    pauseTimer,
    resumeTimer,
    resetTimer,
    finishActiveSession,
    floatMode,
    pipWindow,
    toggleFloatWindow,
    openDesktopPiP,
    closeFloatWindow,
  };
}
