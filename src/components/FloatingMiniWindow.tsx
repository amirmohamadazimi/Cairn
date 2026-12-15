import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Coffee, GripHorizontal, Pause, Play, SkipForward, X } from 'lucide-react';
import type { FocusTimerController } from '../hooks/useFocusTimer';
import { CELESTIAL_CATALOG, formatClock } from '../utils/focusEngine';
import { CelestialSwatch } from './SkyIllustration';

interface FloatingMiniWindowProps {
  timer: FocusTimerController;
  onJumpToFocus?: () => void;
}

const MiniWindowContent: React.FC<{
  timer: FocusTimerController;
  isDocPiP: boolean;
  onJumpToFocus?: () => void;
  onPointerDownHeader?: (e: React.PointerEvent<HTMLDivElement>) => void;
}> = ({ timer, isDocPiP, onJumpToFocus, onPointerDownHeader }) => {
  const isRest = timer.phase === 'rest';
  const celestialMeta = CELESTIAL_CATALOG[timer.projectedCelestialType];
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
      className={`text-slate-100 select-none flex flex-col justify-between ${
        isRest ? 'bg-[#120F26]' : 'bg-[#0B1120]'
      } ${
        isDocPiP
          ? 'w-full h-screen max-w-md mx-auto p-4'
          : 'w-[292px] rounded-xl border border-slate-700/80 shadow-2xl overflow-hidden'
      }`}
    >
      {/* Top Drag / Header Bar */}
      <div
        onPointerDown={onPointerDownHeader}
        className={`flex items-center justify-between gap-2 ${
          isDocPiP
            ? 'pb-2 border-b border-slate-800/80'
            : 'px-3.5 py-2.5 bg-slate-900/90 border-b border-slate-800 cursor-grab active:cursor-grabbing touch-none'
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
            className={`text-[11px] font-medium whitespace-nowrap ${
              isRest ? 'text-violet-300' : 'text-teal-300'
            }`}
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
              className="px-2 py-0.5 text-[11px] font-medium text-slate-400 hover:text-white rounded transition-colors whitespace-nowrap"
            >
              Open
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

      {/* Main Cosmic Countdown Stage */}
      <div
        className={
          isDocPiP ? 'py-3 flex items-center gap-3.5' : 'px-4 py-3.5 flex items-center gap-3.5'
        }
      >
        {/* Mini orbital progress ring + live animated celestial glyph or rest moon */}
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
                isRest ? '#A78BFA' : timer.timerState === 'running' ? '#2DD4BF' : '#64748B'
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
              />
            )}
          </div>
        </div>

        {/* Tabular countdown & active task */}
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
              : celestialMeta.name}
          </p>
        </div>
      </div>

      {/* Action Controls */}
      <div
        className={`flex items-center gap-2 ${
          isDocPiP ? 'pt-2 border-t border-slate-800/80' : 'px-4 pb-3.5 pt-1'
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
  onJumpToFocus,
}) => {
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!dragOffsetRef.current) return;
      const widgetW = 292;
      const widgetH = 176;
      const nextX = Math.max(
        12,
        Math.min(window.innerWidth - widgetW - 12, e.clientX - dragOffsetRef.current.dx)
      );
      const nextY = Math.max(
        12,
        Math.min(window.innerHeight - widgetH - 12, e.clientY - dragOffsetRef.current.dy)
      );
      setPosition({ x: nextX, y: nextY });
    };

    const handlePointerUp = () => {
      dragOffsetRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect) return;
    dragOffsetRef.current = {
      dx: e.clientX - rect.left,
      dy: e.clientY - rect.top,
    };
    if (!position) {
      setPosition({ x: rect.left, y: rect.top });
    }
  };

  if (timer.floatMode === 'doc-pip' && timer.pipWindow) {
    return createPortal(
      <MiniWindowContent timer={timer} isDocPiP />,
      timer.pipWindow.document.body
    );
  }

  if (timer.floatMode === 'in-app') {
    return (
      <div
        role="region"
        aria-label="Floating focus timer"
        className="fixed z-40"
        style={
          position
            ? { left: `${position.x}px`, top: `${position.y}px` }
            : { right: '20px', bottom: '20px' }
        }
      >
        <MiniWindowContent
          timer={timer}
          isDocPiP={false}
          onJumpToFocus={onJumpToFocus}
          onPointerDownHeader={handleHeaderPointerDown}
        />
      </div>
    );
  }

  return null;
};
