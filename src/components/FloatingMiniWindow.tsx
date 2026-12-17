import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Coffee,
  GripHorizontal,
  MoveHorizontal,
  MoveVertical,
  Pause,
  PictureInPicture2,
  Pin,
  Play,
  SkipForward,
  X,
} from 'lucide-react';
import type { FocusTimerController } from '../hooks/useFocusTimer';
import type { CelestialSkinId, FloatingMotionMode } from '../types/focus';
import { getCelestialSkin } from '../utils/celestialSkins';
import {
  clampFloatingPosition,
  createFloatingMotionState,
  stepFloatingMotion,
  type FloatingBounds,
  type FloatingMotionState,
} from '../utils/floatingMotion';
import { CELESTIAL_CATALOG, formatClock } from '../utils/focusEngine';
import { CelestialSwatch } from './SkyIllustration';

const FLOAT_MOTION_STORAGE_KEY = 'cairn_float_motion_v1';
const WIDGET_WIDTH = 304;
const WIDGET_HEIGHT = 204;
const MARGIN = 14;

function getViewportBounds(): FloatingBounds {
  if (typeof window === 'undefined') {
    return { minX: MARGIN, maxX: 600, minY: 64, maxY: 500 };
  }
  return {
    minX: MARGIN,
    maxX: Math.max(MARGIN, window.innerWidth - WIDGET_WIDTH - MARGIN),
    minY: 64,
    maxY: Math.max(64, window.innerHeight - WIDGET_HEIGHT - MARGIN),
  };
}

function getInitialMotionMode(): FloatingMotionMode {
  try {
    const saved = window.localStorage.getItem(FLOAT_MOTION_STORAGE_KEY);
    if (saved === 'vh' || saved === 'h' || saved === 'v' || saved === 'pinned') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'vh';
}

interface FloatingMiniWindowProps {
  timer: FocusTimerController;
  skinId: CelestialSkinId;
  onJumpToFocus?: () => void;
}

const MiniWindowContent: React.FC<{
  timer: FocusTimerController;
  skinId: CelestialSkinId;
  isDocPiP: boolean;
  motionMode: FloatingMotionMode;
  onChangeMotionMode: (mode: FloatingMotionMode) => void;
  onJumpToFocus?: () => void;
  onPointerDownHeader?: (e: React.PointerEvent<HTMLDivElement>) => void;
}> = ({
  timer,
  skinId,
  isDocPiP,
  motionMode,
  onChangeMotionMode,
  onJumpToFocus,
  onPointerDownHeader,
}) => {
  const isRest = timer.phase === 'rest';
  const celestialMeta = CELESTIAL_CATALOG[timer.projectedCelestialType];
  const skin = getCelestialSkin(skinId);
  const ringRadius = 24;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - timer.progressRatio);

  const statusText = isRest
    ? timer.timerState === 'paused'
      ? 'Rest paused'
      : timer.timerState === 'running'
      ? 'Resting'
      : 'Rest ready'
    : timer.timerState === 'running'
    ? 'Focusing'
    : timer.timerState === 'paused'
    ? 'Paused'
    : 'Ready';

  return (
    <div
      data-testid="floating-mini-window"
      data-motion-mode={motionMode}
      className={`text-slate-100 select-none flex flex-col justify-between ${
        isRest ? 'bg-[#120F26]/96' : 'bg-[#0B1120]/96'
      } ${
        isDocPiP
          ? 'w-full h-screen max-w-md mx-auto p-4'
          : 'w-[304px] rounded-xl border border-slate-700/80 shadow-2xl overflow-hidden'
      }`}
    >
      {/* Top Drag / Header Bar */}
      <div
        onPointerDown={onPointerDownHeader}
        className={`flex items-center justify-between gap-2 ${
          isDocPiP
            ? 'pb-2 border-b border-slate-800/80'
            : 'px-3.5 py-2 bg-slate-900/90 border-b border-slate-800 cursor-grab active:cursor-grabbing touch-none'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {!isDocPiP && (
            <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
          )}
          <span className="font-display text-xs font-semibold tracking-tight text-white whitespace-nowrap">
            Cairn
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span
            className="text-[11px] font-medium whitespace-nowrap"
            style={{ color: isRest ? '#C4B5FD' : skin.sky.accent }}
          >
            {statusText}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isDocPiP && onJumpToFocus && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onJumpToFocus}
              className="px-1.5 py-0.5 text-[11px] font-medium text-slate-400 hover:text-white rounded transition-colors whitespace-nowrap"
            >
              Open
            </button>
          )}
          {!isDocPiP && (
            <button
              type="button"
              aria-label="Pop out desktop Picture-in-Picture window"
              title="Pop out desktop Picture-in-Picture window"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => void timer.openDesktopPiP()}
              className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            aria-label="Close floating timer"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={timer.closeFloatWindow}
            className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Orthogonal Line Motion Mode Selector */}
      {!isDocPiP && (
        <div
          aria-label="Floating path mode"
          className="px-3.5 py-1.5 bg-slate-900/55 border-b border-slate-800/70 flex items-center justify-between gap-2 text-[10px]"
        >
          <span className="text-slate-400 truncate">Drag anywhere · glides in lines</span>
          <div className="inline-flex items-center gap-0.5 bg-slate-950/80 border border-slate-800 rounded-md p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onChangeMotionMode('vh')}
              aria-pressed={motionMode === 'vh'}
              title="Move in vertical & horizontal lines from where you put it"
              className={`px-1.5 py-0.5 rounded font-mono font-medium transition-colors ${
                motionMode === 'vh'
                  ? 'bg-white text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              V+H
            </button>
            <button
              type="button"
              onClick={() => onChangeMotionMode('h')}
              aria-pressed={motionMode === 'h'}
              title="Move strictly horizontally along placed row"
              aria-label="Horizontal line motion"
              className={`px-1.5 py-0.5 rounded transition-colors ${
                motionMode === 'h'
                  ? 'bg-white text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MoveHorizontal className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onChangeMotionMode('v')}
              aria-pressed={motionMode === 'v'}
              title="Move strictly vertically along placed column"
              aria-label="Vertical line motion"
              className={`px-1.5 py-0.5 rounded transition-colors ${
                motionMode === 'v'
                  ? 'bg-white text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MoveVertical className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onChangeMotionMode('pinned')}
              aria-pressed={motionMode === 'pinned'}
              title="Pin stationary where placed"
              aria-label="Pin stationary"
              className={`px-1.5 py-0.5 rounded transition-colors ${
                motionMode === 'pinned'
                  ? 'bg-white text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Pin className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Main Cosmic Countdown Stage */}
      <div
        className={
          isDocPiP ? 'py-3 flex items-center gap-3.5' : 'px-4 py-3 flex items-center gap-3.5'
        }
      >
        <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
            <circle
              cx="28"
              cy="28"
              r={ringRadius}
              fill="none"
              stroke="#1E293B"
              strokeWidth="3"
            />
            <circle
              cx="28"
              cy="28"
              r={ringRadius}
              fill="none"
              stroke={
                isRest ? '#A78BFA' : timer.timerState === 'running' ? skin.sky.accent : '#64748B'
              }
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            {isRest ? (
              <div className="w-8 h-8 rounded-lg bg-violet-950/90 flex items-center justify-center">
                <Coffee className="w-4 h-4 text-violet-300" aria-hidden="true" />
              </div>
            ) : (
              <CelestialSwatch
                type={timer.projectedCelestialType}
                size={34}
                animate={timer.timerState !== 'paused'}
                skinId={skinId}
              />
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div
            data-testid="floating-timer-display"
            className="font-mono tabular-nums text-2xl font-semibold tracking-tight text-white leading-none"
          >
            {formatClock(timer.remainingSeconds)}
          </div>
          <p className="text-xs font-medium text-slate-200 truncate mt-1.5">
            {isRest
              ? 'Breathe, stretch & recharge'
              : timer.taskTitle.trim() || `${timer.targetMinutes}m focus block`}
          </p>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">
            {isRest
              ? `${timer.targetMinutes}/${timer.restMinutes} Pomodoro Rest`
              : `${celestialMeta.name} · ${skin.name}`}
          </p>
        </div>
      </div>

      {/* Action Controls */}
      <div
        className={`flex items-center gap-2 ${
          isDocPiP ? 'pt-2 border-t border-slate-800/80' : 'px-4 pb-3 pt-0.5'
        }`}
      >
        {timer.timerState === 'running' ? (
          <>
            <button
              type="button"
              onClick={timer.pauseTimer}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-950 bg-white rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pause</span>
            </button>
            {isRest ? (
              <button
                type="button"
                onClick={timer.skipRest}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-200 bg-violet-950/80 border border-violet-700/70 rounded-lg hover:bg-violet-900/80 transition-colors whitespace-nowrap"
              >
                <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Skip rest</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void timer.finishActiveSession('completed')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-200 bg-teal-950/80 border border-teal-700/70 rounded-lg hover:bg-teal-900/80 transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Finish</span>
              </button>
            )}
          </>
        ) : timer.timerState === 'paused' ? (
          <>
            <button
              type="button"
              onClick={timer.resumeTimer}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-950 bg-white rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Resume</span>
            </button>
            {isRest ? (
              <button
                type="button"
                onClick={timer.skipRest}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-violet-200 bg-violet-950/80 border border-violet-700/70 rounded-lg hover:bg-violet-900/80 transition-colors whitespace-nowrap"
              >
                <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Skip rest</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void timer.finishActiveSession('completed')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-200 bg-teal-950/80 border border-teal-700/70 rounded-lg hover:bg-teal-900/80 transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Finish</span>
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={timer.startTimer}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-950 bg-white rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isRest ? 'Start rest' : 'Start focus'}</span>
          </button>
        )}
      </div>
    </div>
  );
};

export const FloatingMiniWindow: React.FC<FloatingMiniWindowProps> = ({
  timer,
  skinId,
  onJumpToFocus,
}) => {
  const [motionMode, setMotionMode] = useState<FloatingMotionMode>(getInitialMotionMode);
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    const bounds = getViewportBounds();
    return {
      x: Math.max(bounds.minX, bounds.maxX - 18),
      y: Math.max(bounds.minY, Math.min(bounds.maxY, Math.round(bounds.minY + (bounds.maxY - bounds.minY) * 0.25))),
    };
  });
  const [isHovered, setIsHovered] = useState(false);

  const motionStateRef = useRef<FloatingMotionState>(
    createFloatingMotionState(position.x, position.y, motionMode, getViewportBounds())
  );
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const isHoveredRef = useRef(false);
  isHoveredRef.current = isHovered;

  const handleChangeMotionMode = (nextMode: FloatingMotionMode) => {
    setMotionMode(nextMode);
    try {
      window.localStorage.setItem(FLOAT_MOTION_STORAGE_KEY, nextMode);
    } catch {
      // ignore
    }
    const bounds = getViewportBounds();
    const cur = motionStateRef.current;
    motionStateRef.current = createFloatingMotionState(cur.x, cur.y, nextMode, bounds);
  };

  // Keep position clamped on resize and reset patrol anchor smoothly when opening
  useEffect(() => {
    if (timer.floatMode !== 'in-app') return;

    const bounds = getViewportBounds();
    const clamped = clampFloatingPosition(motionStateRef.current.x, motionStateRef.current.y, bounds);
    motionStateRef.current = createFloatingMotionState(clamped.x, clamped.y, motionMode, bounds);
    setPosition(clamped);

    const handleResize = () => {
      const nextBounds = getViewportBounds();
      const nextPos = clampFloatingPosition(motionStateRef.current.x, motionStateRef.current.y, nextBounds);
      motionStateRef.current = {
        ...motionStateRef.current,
        x: nextPos.x,
        y: nextPos.y,
      };
      setPosition(nextPos);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [timer.floatMode, motionMode]);

  // Smooth vertical & horizontal line patrol animation
  useEffect(() => {
    if (timer.floatMode !== 'in-app' || motionMode === 'pinned') return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!dragOffsetRef.current && !isHoveredRef.current) {
        const bounds = getViewportBounds();
        const nextState = stepFloatingMotion(motionStateRef.current, dt, bounds, 92);
        motionStateRef.current = nextState;
        setPosition({
          x: Math.round(nextState.x * 10) / 10,
          y: Math.round(nextState.y * 10) / 10,
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [timer.floatMode, motionMode]);

  // Drag anywhere via header bar and resume orthogonal patrol from dropped coordinates
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!dragOffsetRef.current) return;
      const bounds = getViewportBounds();
      const nextPos = clampFloatingPosition(
        e.clientX - dragOffsetRef.current.dx,
        e.clientY - dragOffsetRef.current.dy,
        bounds
      );
      motionStateRef.current = {
        ...motionStateRef.current,
        x: nextPos.x,
        y: nextPos.y,
      };
      setPosition(nextPos);
    };

    const handlePointerUp = () => {
      if (!dragOffsetRef.current) return;
      dragOffsetRef.current = null;
      const bounds = getViewportBounds();
      motionStateRef.current = createFloatingMotionState(
        motionStateRef.current.x,
        motionStateRef.current.y,
        motionMode,
        bounds
      );
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [motionMode]);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect) return;
    dragOffsetRef.current = {
      dx: e.clientX - rect.left,
      dy: e.clientY - rect.top,
    };
    motionStateRef.current = {
      ...motionStateRef.current,
      x: rect.left,
      y: rect.top,
    };
    setPosition({ x: rect.left, y: rect.top });
  };

  if (timer.floatMode === 'doc-pip' && timer.pipWindow) {
    return createPortal(
      <MiniWindowContent
        timer={timer}
        skinId={skinId}
        isDocPiP
        motionMode={motionMode}
        onChangeMotionMode={handleChangeMotionMode}
      />,
      timer.pipWindow.document.body
    );
  }

  if (timer.floatMode === 'in-app') {
    return (
      <div
        role="region"
        aria-label="Floating focus timer"
        onPointerEnter={() => setIsHovered(true)}
        onPointerLeave={() => setIsHovered(false)}
        className="fixed z-40"
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
        }}
      >
        <MiniWindowContent
          timer={timer}
          skinId={skinId}
          isDocPiP={false}
          motionMode={motionMode}
          onChangeMotionMode={handleChangeMotionMode}
          onJumpToFocus={onJumpToFocus}
          onPointerDownHeader={handleHeaderPointerDown}
        />
      </div>
    );
  }

  return null;
};
