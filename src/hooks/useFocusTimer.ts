import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CelestialType, FocusSession, FocusTag, SessionDraftInput } from '../types/focus';
import {
  CELESTIAL_CATALOG,
  computeElapsedMinutes,
  computeRemainingSeconds,
  determineCelestialType,
  formatClock,
  formatDateKey,
  formatMinutes,
  MAX_TAGS_PER_SESSION,
} from '../utils/focusEngine';

export type TimerState = 'idle' | 'running' | 'paused';
export type FloatMode = 'closed' | 'doc-pip' | 'video-pip' | 'in-app';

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
  targetMinutes: number;
  remainingSeconds: number;
  timerState: TimerState;
  progressRatio: number;
  projectedCelestialType: CelestialType;
  formError: string | null;
  setFormError: (msg: string | null) => void;
  lastLoggedSessionId: string | null;
  setLastLoggedSessionId: (id: string | null) => void;
  selectPreset: (minutes: number) => void;
  startTimer: () => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  resetTimer: () => void;
  finishActiveSession: (status: 'completed' | 'abandoned') => Promise<void>;
  floatMode: FloatMode;
  pipWindow: Window | null;
  toggleFloatWindow: () => Promise<void>;
  closeFloatWindow: () => void;
}

function copyStylesToWindow(targetWin: Window) {
  const head = targetWin.document.head;
  // Clone stylesheet links and inline style tags
  Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).forEach((node) => {
    head.appendChild(node.cloneNode(true));
  });
  // Fallback for CSSOM-only style sheets
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      if (!sheet.href && sheet.ownerNode instanceof HTMLStyleElement && sheet.ownerNode.textContent) {
        return; // already cloned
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
    remainingSeconds: number;
    targetMinutes: number;
    timerState: TimerState;
    taskTitle: string;
    celestialType: CelestialType;
    nowMs: number;
  }
) {
  // Deep cosmic gradient background
  const bg = ctx.createRadialGradient(width * 0.3, height * 0.25, 10, width * 0.5, height * 0.5, width * 0.85);
  bg.addColorStop(0, '#172546');
  bg.addColorStop(0.6, '#0E172E');
  bg.addColorStop(1, '#080D1B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Twinkling background stars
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

  // Progress arc + animated celestial core on left
  const cx = 92;
  const cy = height / 2;
  const radius = 52;
  const totalSec = Math.max(1, state.targetMinutes * 60);
  const progress = state.timerState === 'idle' ? 0 : Math.min(1, Math.max(0, (totalSec - state.remainingSeconds) / totalSec));

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  const meta = CELESTIAL_CATALOG[state.celestialType];
  ctx.strokeStyle = state.timerState === 'running' ? '#2DD4BF' : '#94A3B8';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
  ctx.stroke();

  // Gentle floating celestial orb inside ring
  const floatY = Math.sin(t * 1.6) * 3;
  const orbGlow = ctx.createRadialGradient(cx, cy + floatY, 4, cx, cy + floatY, 34);
  orbGlow.addColorStop(0, meta.primaryColor);
  orbGlow.addColorStop(0.55, meta.glowColor);
  orbGlow.addColorStop(1, 'rgba(8, 13, 27, 0)');
  ctx.fillStyle = orbGlow;
  ctx.beginPath();
  ctx.arc(cx, cy + floatY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting ring for wormhole/jupiter/sun flair
  ctx.save();
  ctx.translate(cx, cy + floatY);
  ctx.rotate(t * 0.45);
  ctx.strokeStyle = meta.primaryColor;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = state.celestialType === 'wormhole' ? '#020617' : meta.primaryColor;
  ctx.beginPath();
  ctx.arc(cx, cy + floatY, 13, 0, Math.PI * 2);
  ctx.fill();
  if (state.celestialType === 'wormhole') {
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Right side: countdown clock + task info
  const textX = 166;
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
  const statusLabel =
    state.timerState === 'running'
      ? 'FOCUSING'
      : state.timerState === 'paused'
      ? 'PAUSED'
      : 'READY';
  ctx.fillText(`CAIRN · ${statusLabel}`, textX, 68);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 44px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(formatClock(state.remainingSeconds), textX, 120);

  const label = state.taskTitle.trim() || `${meta.name} (${state.targetMinutes}m)`;
  const truncated = label.length > 24 ? `${label.slice(0, 23)}…` : label;
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 13px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(truncated, textX, 150);

  ctx.fillStyle = '#5EEAD4';
  ctx.font = '500 11px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(meta.name, textX, 174);
}

export function useFocusTimer({
  tags,
  onLogSession,
  onNotify,
}: UseFocusTimerOptions): FocusTimerController {
  const [targetMinutes, setTargetMinutes] = useState<number>(25);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(25 * 60);
  const [timerState, setTimerState] = useState<TimerState>('idle');

  const [taskTitle, setTaskTitleState] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(() =>
    tags.length > 0 ? [tags[0].name] : ['Deep Work']
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [lastLoggedSessionId, setLastLoggedSessionId] = useState<string | null>(null);

  // Floating window state
  const [floatMode, setFloatMode] = useState<FloatMode>('closed');
  const [pipWindow, setPipWindow] = useState<Window | null>(null);

  // Wall-clock deadline refs — immune to background setInterval throttling
  const endAtMsRef = useRef<number | null>(null);
  const pausedRemainingMsRef = useRef<number>(25 * 60 * 1000);
  const sessionStartedAtRef = useRef<number | null>(null);
  const completingRef = useRef<boolean>(false);
  const originalTitleRef = useRef<string>(
    typeof document !== 'undefined' ? document.title : 'Cairn'
  );

  // Video PiP resources
  const videoPipRef = useRef<{
    canvas: HTMLCanvasElement;
    video: HTMLVideoElement;
    intervalId: number;
    stream: MediaStream;
  } | null>(null);

  // Keep latest values accessible to callbacks & canvas renderer
  const latestRef = useRef({
    taskTitle,
    selectedTags,
    targetMinutes,
    remainingSeconds,
    timerState,
    onLogSession,
    onNotify,
  });
  latestRef.current = {
    taskTitle,
    selectedTags,
    targetMinutes,
    remainingSeconds,
    timerState,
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

  const selectPreset = useCallback((mins: number) => {
    if (latestRef.current.timerState !== 'idle') return;
    setTargetMinutes(mins);
    setRemainingSeconds(mins * 60);
    pausedRemainingMsRef.current = mins * 60 * 1000;
  }, []);

  const finishActiveSession = useCallback(async (status: 'completed' | 'abandoned') => {
    if (completingRef.current) return;
    completingRef.current = true;
    try {
      const {
        taskTitle: title,
        selectedTags: activeTags,
        targetMinutes: target,
        onLogSession: logSession,
        onNotify: notify,
      } = latestRef.current;

      // Compute exact wall-clock remaining seconds at the instant of finishing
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
      });

      if (result.ok) {
        endAtMsRef.current = null;
        pausedRemainingMsRef.current = target * 60 * 1000;
        sessionStartedAtRef.current = null;
        setTimerState('idle');
        setRemainingSeconds(target * 60);
        setTaskTitleState('');
        setLastLoggedSessionId(result.session.id);
        const skyName = CELESTIAL_CATALOG[result.session.celestialType].name;
        notify(
          status === 'completed'
            ? `Added ${skyName} to your sky (${formatMinutes(result.session.durationMinutes)})`
            : `Logged unfinished session (${formatMinutes(result.session.durationMinutes)})`
        );
      } else {
        setFormError(result.error);
      }
    } finally {
      completingRef.current = false;
    }
  }, []);

  const startTimer = useCallback(() => {
    setFormError(null);
    const { taskTitle: title, selectedTags: activeTags, targetMinutes: target, timerState: state } =
      latestRef.current;

    if (!title.trim()) {
      setFormError('Enter what you are focusing on before starting the timer.');
      return;
    }
    if (activeTags.length === 0) {
      setFormError('Select or add at least one tag for this task.');
      return;
    }

    const now = Date.now();
    if (state === 'idle') {
      const totalMs = target * 60 * 1000;
      sessionStartedAtRef.current = now;
      pausedRemainingMsRef.current = totalMs;
      endAtMsRef.current = now + totalMs;
      setRemainingSeconds(target * 60);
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
    const target = latestRef.current.targetMinutes;
    endAtMsRef.current = null;
    pausedRemainingMsRef.current = target * 60 * 1000;
    sessionStartedAtRef.current = null;
    setTimerState('idle');
    setRemainingSeconds(target * 60);
  }, []);

  // Wall-clock tick loop + visibility/focus resync
  useEffect(() => {
    if (timerState !== 'running') return;

    const syncWallClock = () => {
      if (endAtMsRef.current === null) return;
      const secs = computeRemainingSeconds(endAtMsRef.current, Date.now());
      setRemainingSeconds(secs);
      if (secs <= 0 && !completingRef.current) {
        void finishActiveSession('completed');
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
  }, [timerState, finishActiveSession]);

  // Keep browser tab title synced to live timer so users can glance while in other tabs
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (timerState === 'running') {
      const label = taskTitle.trim() ? `${taskTitle.trim().slice(0, 28)} · ` : '';
      document.title = `${formatClock(remainingSeconds)} · ${label}Cairn`;
    } else if (timerState === 'paused') {
      document.title = `Paused ${formatClock(remainingSeconds)} · Cairn`;
    } else {
      document.title = originalTitleRef.current;
    }
  }, [timerState, remainingSeconds, taskTitle]);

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

  // Cleanup floating windows on unmount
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

  const toggleFloatWindow = useCallback(async () => {
    if (floatMode !== 'closed') {
      closeFloatWindow();
      return;
    }

    // Tier 1: Document Picture-in-Picture (interactive OS-level floating desktop window)
    const docPiP = (window as WindowWithDocPiP).documentPictureInPicture;
    if (docPiP && typeof docPiP.requestWindow === 'function') {
      try {
        const win = await docPiP.requestWindow({ width: 320, height: 224 });
        win.document.title = 'Cairn Mini';
        copyStylesToWindow(win);
        win.document.body.className = 'bg-[#0B1120] text-white m-0 overflow-hidden antialiased';
        win.addEventListener('pagehide', () => {
          setPipWindow(null);
          setFloatMode((prev) => (prev === 'doc-pip' ? 'closed' : prev));
        });
        setPipWindow(win);
        setFloatMode('doc-pip');
        return;
      } catch {
        // Blocked by iframe sandbox or browser policy; cascade to Tier 2
      }
    }

    // Tier 2: HTML5 Video Picture-in-Picture backed by live Canvas stream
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
              remainingSeconds: liveSec,
              targetMinutes: cur.targetMinutes,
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
        // Blocked by iframe sandbox or headless browser; cascade to Tier 3
      }
    }

    // Tier 3: Draggable in-app floating mini-window (always available)
    setFloatMode('in-app');
  }, [floatMode, closeFloatWindow, cleanupVideoPiP]);

  const totalSec = Math.max(1, targetMinutes * 60);
  const progressRatio = useMemo(
    () => (timerState === 'idle' ? 0 : Math.min(1, Math.max(0, (totalSec - remainingSeconds) / totalSec))),
    [timerState, totalSec, remainingSeconds]
  );

  const projectedCelestialType = useMemo(
    () => determineCelestialType(targetMinutes, 'completed'),
    [targetMinutes]
  );

  return {
    taskTitle,
    setTaskTitle,
    selectedTags,
    setSelectedTags,
    toggleTag,
    targetMinutes,
    remainingSeconds,
    timerState,
    progressRatio,
    projectedCelestialType,
    formError,
    setFormError,
    lastLoggedSessionId,
    setLastLoggedSessionId,
    selectPreset,
    startTimer,
    pauseTimer,
    resumeTimer,
    resetTimer,
    finishActiveSession,
    floatMode,
    pipWindow,
    toggleFloatWindow,
    closeFloatWindow,
  };
}
