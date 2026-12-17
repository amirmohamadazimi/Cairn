import React, { useEffect, useImperativeHandle, useRef } from 'react';
import type { CelestialSkinId, CelestialType, FocusSession, TimerPhase } from '../types/focus';
import { getCelestialSkin, type CelestialSkinDefinition } from '../utils/celestialSkins';
import {
  applyGravityPulse,
  buildInitialBodies,
  createCometBody,
  DEFAULT_PHYSICS_CONFIG,
  stepCosmosPhysics,
  triggerCollisionClash,
  type PhysicsBody,
  type PhysicsSpark,
} from '../utils/cosmosPhysics';

export interface CosmosCanvasHandle {
  launchComet: () => void;
  triggerPulse: () => void;
  triggerClash: () => void;
  resetOrbits: () => void;
}

interface CosmosCanvasProps {
  sessions: FocusSession[];
  selectedSessionId: string | null;
  onSelectSession: (session: FocusSession | null) => void;
  gravityEnabled: boolean;
  showTrails: boolean;
  phase: TimerPhase;
  skinId: CelestialSkinId;
  activePreview?: {
    celestialType: CelestialType;
    progress: number;
    isRunning: boolean;
  } | null;
  className?: string;
}

interface BgStar {
  nx: number;
  ny: number;
  r: number;
  baseAlpha: number;
  speed: number;
  phase: number;
  tint: string;
}

interface RippleWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

function createStarfield(count = 96): BgStar[] {
  const tints = ['#F8FAFC', '#E2E8F0', '#BAE6FD', '#FEF3C7', '#DDD6FE'];
  const stars: BgStar[] = [];
  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < count; i += 1) {
    stars.push({
      nx: rand(),
      ny: rand(),
      r: 0.55 + rand() * 1.45,
      baseAlpha: 0.22 + rand() * 0.55,
      speed: 0.8 + rand() * 2.1,
      phase: rand() * Math.PI * 2,
      tint: tints[Math.floor(rand() * tints.length)],
    });
  }
  return stars;
}

function drawCelestialBody(
  ctx: CanvasRenderingContext2D,
  body: PhysicsBody,
  t: number,
  isSelected: boolean,
  isHovered: boolean,
  skin: CelestialSkinDefinition
) {
  const { x, y, radius: r, type, spin } = body;
  ctx.save();
  ctx.translate(x, y);

  // Selection or hover orbital reticle
  if (isSelected || isHovered) {
    ctx.save();
    ctx.rotate(t * 0.35);
    ctx.strokeStyle = isSelected ? skin.sky.accent : 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = isSelected ? 1.5 : 1.1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  switch (type) {
    case 'wormhole': {
      const aura = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.15);
      aura.addColorStop(0, skin.wormhole.auraInner);
      aura.addColorStop(0.45, skin.wormhole.auraOuter);
      aura.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(spin);
      ctx.strokeStyle = skin.wormhole.diskPrimary;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.48, r * 0.52, -0.35, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = skin.wormhole.diskAccent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.18, r * 0.42, -0.35, 0.2, Math.PI * 1.15);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(-spin * 0.72);
      ctx.strokeStyle = skin.wormhole.diskSecondary;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.24, r * 0.48, 0.42, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = skin.wormhole.horizonRing;
      ctx.beginPath();
      ctx.arc(r * 1.2, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = skin.wormhole.diskAccent;
      ctx.beginPath();
      ctx.arc(-r * 1.1, r * 0.25, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = skin.wormhole.horizonFill;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = skin.wormhole.horizonRing;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.strokeStyle = skin.wormhole.innerRing;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'nebula': {
      const pulse = 1 + 0.05 * Math.sin(t * 1.4 + spin);
      const glow = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.9 * pulse);
      glow.addColorStop(0, skin.nebula.glowInner);
      glow.addColorStop(0.5, skin.nebula.glowMid);
      glow.addColorStop(1, 'rgba(30, 27, 75, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.9 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(spin * 0.45);
      ctx.fillStyle = skin.nebula.cloudA;
      ctx.beginPath();
      ctx.ellipse(-r * 0.24, r * 0.1, r * 1.05, r * 0.56, 0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = skin.nebula.cloudB;
      ctx.beginPath();
      ctx.ellipse(r * 0.22, -r * 0.14, r * 0.98, r * 0.52, -0.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = skin.nebula.filament;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.95, r * 0.3);
      ctx.bezierCurveTo(-r * 0.3, -r * 0.6, r * 0.3, r * 0.6, r * 0.95, -r * 0.3);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = skin.nebula.starA;
      ctx.beginPath();
      ctx.arc(-r * 0.15, -r * 0.06, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = skin.nebula.starB;
      ctx.beginPath();
      ctx.arc(r * 0.28, r * 0.18, 2.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sun': {
      const coronaPulse = 1 + 0.06 * Math.sin(t * 2.1);
      const glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.3 * coronaPulse);
      glow.addColorStop(0, skin.sun.glow);
      glow.addColorStop(0.55, skin.sun.rayB);
      glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.3 * coronaPulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(spin * 0.6);
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        const inner = r + 3.5;
        const outer = i % 2 === 0 ? r + 11 : r + 7.5;
        ctx.strokeStyle = i % 2 === 0 ? skin.sun.rayA : skin.sun.rayB;
        ctx.lineWidth = i % 2 === 0 ? 1.8 : 1.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
      }
      ctx.restore();

      if (skin.sun.eclipseCore) {
        ctx.fillStyle = skin.sun.core;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = skin.sun.edge;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else {
        const fill = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
        fill.addColorStop(0, skin.sun.core);
        fill.addColorStop(0.5, skin.sun.mid);
        fill.addColorStop(1, skin.sun.edge);
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'jupiter': {
      const glow = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.7);
      glow.addColorStop(0, skin.jupiter.glow);
      glow.addColorStop(1, 'rgba(253, 230, 138, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(-0.28);
      ctx.strokeStyle = skin.jupiter.ring;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.72, r * 0.38, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();

      const base = ctx.createLinearGradient(-r, -r, r, r);
      base.addColorStop(0, skin.jupiter.gradTop);
      base.addColorStop(0.5, skin.jupiter.gradMid);
      base.addColorStop(1, skin.jupiter.gradBottom);
      ctx.fillStyle = base;
      ctx.fillRect(-r, -r, r * 2, r * 2);

      ctx.rotate(-0.24);
      const bandPositions: [number, number][] = [
        [-0.72, 0.24],
        [-0.36, 0.26],
        [-0.02, 0.22],
        [0.26, 0.25],
        [0.58, 0.22],
      ];
      bandPositions.forEach(([by, bh], idx) => {
        ctx.fillStyle = skin.jupiter.bands[idx];
        ctx.fillRect(-r * 1.3, by * r, r * 2.6, bh * r);
      });

      const spotX = Math.sin(spin * 0.5) * r * 0.42;
      ctx.fillStyle = skin.jupiter.spot;
      ctx.beginPath();
      ctx.ellipse(spotX, r * 0.34, r * 0.26, r * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();

      const shade = ctx.createRadialGradient(-r * 0.35, -r * 0.3, r * 0.2, 0, 0, r * 1.1);
      shade.addColorStop(0, 'rgba(255,255,255,0)');
      shade.addColorStop(1, 'rgba(15, 23, 42, 0.42)');
      ctx.fillStyle = shade;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();

      ctx.save();
      ctx.rotate(-0.28);
      ctx.strokeStyle = skin.jupiter.ring;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.72, r * 0.38, 0, 0, Math.PI);
      ctx.stroke();

      const m1x = Math.cos(spin * 1.6) * r * 1.68;
      const m1y = Math.sin(spin * 1.6) * r * 0.38;
      ctx.fillStyle = skin.jupiter.moonA;
      ctx.beginPath();
      ctx.arc(m1x, m1y, 2.7, 0, Math.PI * 2);
      ctx.fill();

      const m2x = Math.cos(-spin * 1.1 + 2.1) * r * 1.42;
      const m2y = Math.sin(-spin * 1.1 + 2.1) * r * 0.31;
      ctx.fillStyle = skin.jupiter.moonB;
      ctx.beginPath();
      ctx.arc(m2x, m2y, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'star': {
      const shimmer = 1 + 0.08 * Math.sin(t * 2.6 + spin);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.9 * shimmer);
      glow.addColorStop(0, skin.star.glow);
      glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.9 * shimmer, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(spin * 0.5);
      ctx.fillStyle = skin.star.cross;
      const d = r * 0.7;
      ctx.beginPath();
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        ctx.lineTo(Math.cos(a + Math.PI / 4) * d * 0.26, Math.sin(a + Math.PI / 4) * d * 0.26);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const grad = ctx.createLinearGradient(-r, -r, r, r);
      grad.addColorStop(0, skin.star.light);
      grad.addColorStop(1, skin.star.dark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      const inner = r * 0.24;
      ctx.moveTo(0, -r * shimmer);
      ctx.quadraticCurveTo(inner, -inner, r * shimmer, 0);
      ctx.quadraticCurveTo(inner, inner, 0, r * shimmer);
      ctx.quadraticCurveTo(-inner, inner, -r * shimmer, 0);
      ctx.quadraticCurveTo(-inner, -inner, 0, -r * shimmer);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'comet': {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.8);
      glow.addColorStop(0, skin.comet.glow);
      glow.addColorStop(0.5, skin.comet.trail);
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = skin.comet.core;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'meteor':
    default: {
      const angle = Math.atan2(body.vy, body.vx);
      ctx.rotate(angle);
      const tail = ctx.createLinearGradient(-r * 2.4, 0, 0, 0);
      tail.addColorStop(0, 'rgba(148, 163, 184, 0)');
      tail.addColorStop(1, skin.meteor.tail);
      ctx.strokeStyle = tail;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 2.4, 0);
      ctx.lineTo(0, 0);
      ctx.stroke();

      ctx.fillStyle = skin.meteor.head;
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

export const CosmosCanvas = React.forwardRef<CosmosCanvasHandle, CosmosCanvasProps>(
  (
    {
      sessions,
      selectedSessionId,
      onSelectSession,
      gravityEnabled,
      showTrails,
      phase,
      skinId,
      activePreview = null,
      className = '',
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);

    const bodiesRef = useRef<PhysicsBody[]>([]);
    const sparksRef = useRef<PhysicsSpark[]>([]);
    const ripplesRef = useRef<RippleWave[]>([]);
    const starsRef = useRef<BgStar[]>(createStarfield(64));
    const sizeRef = useRef<{ width: number; height: number }>({ width: 1200, height: 620 });

    const hoveredIdRef = useRef<string | null>(null);
    const dragRef = useRef<{
      bodyId: string;
      lastX: number;
      lastY: number;
      lastTime: number;
      moved: boolean;
    } | null>(null);

    // Keep reactive props in a ref so the rAF loop mounts once and never tears down
    const propsRef = useRef({
      sessions,
      selectedSessionId,
      onSelectSession,
      gravityEnabled,
      showTrails,
      phase,
      skinId,
      activePreview,
    });
    propsRef.current = {
      sessions,
      selectedSessionId,
      onSelectSession,
      gravityEnabled,
      showTrails,
      phase,
      skinId,
      activePreview,
    };

    // Synchronize bodies whenever today's session list changes
    useEffect(() => {
      const { width, height } = sizeRef.current;
      const existingMap = new Map<string, PhysicsBody>();
      const comets: PhysicsBody[] = [];
      for (const b of bodiesRef.current) {
        if (b.type === 'comet') {
          comets.push(b);
        } else {
          existingMap.set(b.id, b);
        }
      }
      const nextSessionBodies = buildInitialBodies(sessions, width, height, existingMap);
      bodiesRef.current = [...nextSessionBodies, ...comets];
    }, [sessions]);

    useImperativeHandle(
      ref,
      () => ({
        launchComet: () => {
          const { width, height } = sizeRef.current;
          const skin = getCelestialSkin(propsRef.current.skinId);
          const comet = createCometBody(width, height, `comet_${Date.now()}_${Math.random()}`);
          bodiesRef.current.push(comet);
          ripplesRef.current.push({
            x: comet.x,
            y: comet.y,
            radius: 8,
            maxRadius: 90,
            alpha: 0.6,
            color: skin.sky.accent,
          });
        },
        triggerPulse: () => {
          const { width, height } = sizeRef.current;
          const skin = getCelestialSkin(propsRef.current.skinId);
          const cx = width * 0.5;
          const cy = height * 0.46;
          applyGravityPulse(bodiesRef.current, cx, cy, 110);
          ripplesRef.current.push({
            x: cx,
            y: cy,
            radius: 16,
            maxRadius: Math.min(width, height) * 0.58,
            alpha: 0.72,
            color: propsRef.current.phase === 'rest' ? '#A78BFA' : skin.sky.accent,
          });
        },
        triggerClash: () => {
          const { width, height } = sizeRef.current;
          const skin = getCelestialSkin(propsRef.current.skinId);
          const cx = width * 0.5;
          const cy = height * 0.46;
          triggerCollisionClash(bodiesRef.current, cx, cy, 130);
          ripplesRef.current.push({
            x: cx,
            y: cy,
            radius: Math.min(width, height) * 0.36,
            maxRadius: 24,
            alpha: 0.7,
            color: skin.star.dark,
          });
        },
        resetOrbits: () => {
          const { width, height } = sizeRef.current;
          bodiesRef.current = buildInitialBodies(propsRef.current.sessions, width, height);
        },
      }),
      []
    );

    // Mount ResizeObserver + single requestAnimationFrame simulation & render loop once
    useEffect(() => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const syncSize = () => {
        const rect = container.getBoundingClientRect();
        const width = Math.max(320, Math.floor(rect.width));
        const height = Math.max(360, Math.floor(rect.height));
        const dpr = Math.min(1.5, window.devicePixelRatio || 1);
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const prev = sizeRef.current;
        sizeRef.current = { width, height };
        if (bodiesRef.current.length === 0 && propsRef.current.sessions.length > 0) {
          bodiesRef.current = buildInitialBodies(propsRef.current.sessions, width, height);
        } else if (prev.width > 0 && prev.height > 0 && (prev.width !== width || prev.height !== height)) {
          const sx = width / prev.width;
          const sy = height / prev.height;
          for (const b of bodiesRef.current) {
            b.x *= sx;
            b.y *= sy;
          }
        }
      };

      syncSize();
      const resizeObserver = new ResizeObserver(syncSize);
      resizeObserver.observe(container);

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let rafId = 0;
      let lastFrameMs = performance.now();

      // Offscreen cache for static radial sky backdrop + galactic dust haze (rebuilt only on resize or phase change)
      const bgCacheCanvas = document.createElement('canvas');
      let bgCacheKey = '';

      const drawBackdropToCache = (
        width: number,
        height: number,
        isRest: boolean,
        skin: CelestialSkinDefinition
      ) => {
        bgCacheCanvas.width = width;
        bgCacheCanvas.height = height;
        const bctx = bgCacheCanvas.getContext('2d');
        if (!bctx) return;

        const bgGrad = bctx.createRadialGradient(
          width * 0.5,
          height * 0.34,
          20,
          width * 0.5,
          height * 0.5,
          Math.max(width, height) * 0.85
        );
        if (isRest) {
          bgGrad.addColorStop(0, skin.sky.restCenter);
          bgGrad.addColorStop(0.48, skin.sky.restMid);
          bgGrad.addColorStop(1, skin.sky.edge);
        } else {
          bgGrad.addColorStop(0, skin.sky.center);
          bgGrad.addColorStop(0.5, skin.sky.mid);
          bgGrad.addColorStop(1, skin.sky.edge);
        }
        bctx.fillStyle = bgGrad;
        bctx.fillRect(0, 0, width, height);

        const hazeA = bctx.createRadialGradient(
          width * 0.22,
          height * 0.3,
          10,
          width * 0.22,
          height * 0.3,
          width * 0.36
        );
        hazeA.addColorStop(0, isRest ? 'rgba(139, 92, 246, 0.14)' : skin.sky.hazeA);
        hazeA.addColorStop(1, 'rgba(5, 9, 20, 0)');
        bctx.fillStyle = hazeA;
        bctx.fillRect(0, 0, width, height);

        const hazeB = bctx.createRadialGradient(
          width * 0.78,
          height * 0.62,
          10,
          width * 0.78,
          height * 0.62,
          width * 0.34
        );
        hazeB.addColorStop(0, isRest ? 'rgba(45, 212, 191, 0.10)' : skin.sky.hazeB);
        hazeB.addColorStop(1, 'rgba(5, 9, 20, 0)');
        bctx.fillStyle = hazeB;
        bctx.fillRect(0, 0, width, height);
      };

      const isVisibleRef = { current: true };
      const intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          isVisibleRef.current = entry ? entry.isIntersecting : true;
        },
        { threshold: 0.02 }
      );
      intersectionObserver.observe(container);

      let timeoutId = 0;
      const MIN_FRAME_INTERVAL_MS = 33;
      const scheduleNextFrame = (frameDurationMs: number) => {
        if (!isVisibleRef.current || document.hidden) {
          timeoutId = window.setTimeout(() => {
            lastFrameMs = performance.now();
            rafId = window.requestAnimationFrame(renderFrame);
          }, 220);
          return;
        }
        const waitMs = Math.max(12, MIN_FRAME_INTERVAL_MS - Math.round(frameDurationMs));
        timeoutId = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(renderFrame);
        }, waitMs);
      };

      const renderFrame = (nowMs: number) => {
        const frameStartMs = performance.now();
        if (!isVisibleRef.current || document.hidden) {
          lastFrameMs = nowMs;
          scheduleNextFrame(0);
          return;
        }

        const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
        lastFrameMs = nowMs;
        const t = nowMs / 1000;

        const { width, height } = sizeRef.current;
        const cur = propsRef.current;
        const skin = getCelestialSkin(cur.skinId);

        // 1. Step physics simulation
        if (!prefersReducedMotion) {
          const newSparks = stepCosmosPhysics(
            bodiesRef.current,
            dt,
            width,
            height,
            {
              ...DEFAULT_PHYSICS_CONFIG,
              gravityEnabled: cur.gravityEnabled,
            },
            dragRef.current?.bodyId ?? null
          );
          if (newSparks.length > 0) {
            sparksRef.current.push(...newSparks);
            if (sparksRef.current.length > 180) {
              sparksRef.current.splice(0, sparksRef.current.length - 180);
            }
            // Spawn crisp impact shockwave ring at first spark origin
            ripplesRef.current.push({
              x: newSparks[0].x,
              y: newSparks[0].y,
              radius: 6,
              maxRadius: 56,
              alpha: 0.65,
              color: skin.sky.accent,
            });
            if (ripplesRef.current.length > 16) {
              ripplesRef.current.splice(0, ripplesRef.current.length - 16);
            }
          }

          // Prune expired or off-screen comets
          bodiesRef.current = bodiesRef.current.filter((b) => {
            if (b.type !== 'comet') return true;
            if (b.ttl !== undefined && b.ttl <= 0) return false;
            return b.x > -120 && b.x < width + 120 && b.y > -120 && b.y < height + 120;
          });
        }

        // Step sparks & ripples
        for (let i = sparksRef.current.length - 1; i >= 0; i -= 1) {
          const sp = sparksRef.current[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vx *= 0.96;
          sp.vy *= 0.96;
          sp.life -= dt;
          if (sp.life <= 0) sparksRef.current.splice(i, 1);
        }
        for (let i = ripplesRef.current.length - 1; i >= 0; i -= 1) {
          const rp = ripplesRef.current[i];
          const diff = rp.maxRadius - rp.radius;
          rp.radius += diff * Math.min(1, dt * 3.2) + Math.sign(diff) * dt * 32;
          rp.alpha -= dt * 0.55;
          if (rp.alpha <= 0 || Math.abs(rp.maxRadius - rp.radius) < 2) {
            ripplesRef.current.splice(i, 1);
          }
        }

        // 2. Blit cached deep cosmic observatory sky
        const isRest = cur.phase === 'rest';
        const nextBgKey = `${width}x${height}x${isRest ? 'rest' : 'focus'}x${cur.skinId}`;
        if (bgCacheKey !== nextBgKey) {
          drawBackdropToCache(width, height, isRest, skin);
          bgCacheKey = nextBgKey;
        }
        ctx.drawImage(bgCacheCanvas, 0, 0, width, height);

        // Faint rotating observatory celestial grid rings
        ctx.save();
        ctx.translate(width * 0.5, height * 0.46);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
        ctx.lineWidth = 1;
        const ringR = Math.min(width, height) * 0.35;
        ctx.beginPath();
        ctx.ellipse(0, 0, ringR * 1.35, ringR * 0.82, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(t * 0.02);
        ctx.setLineDash([2, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Twinkling starfield
        for (const st of starsRef.current) {
          const twinkle =
            st.baseAlpha * (0.55 + 0.45 * Math.sin(t * st.speed + st.phase));
          ctx.fillStyle = st.tint;
          ctx.globalAlpha = twinkle;
          ctx.beginPath();
          ctx.arc(st.nx * width, st.ny * height, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Subtle gravitational field lines between close heavy bodies when gravity is ON
        if (cur.gravityEnabled && bodiesRef.current.length > 1) {
          ctx.save();
          for (let i = 0; i < bodiesRef.current.length; i += 1) {
            const a = bodiesRef.current[i];
            if (a.type === 'comet') continue;
            for (let j = i + 1; j < bodiesRef.current.length; j += 1) {
              const b = bodiesRef.current[j];
              if (b.type === 'comet') continue;
              const d = Math.hypot(b.x - a.x, b.y - a.y);
              if (d < 290) {
                ctx.globalAlpha = (1 - d / 290) * 0.22;
                ctx.strokeStyle = skin.sky.accent;
                ctx.lineWidth = 1;
                ctx.setLineDash([3, 6]);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
              }
            }
          }
          ctx.restore();
        }

        // Expanding gravity-wave & collision shockwave ripples
        for (const rp of ripplesRef.current) {
          ctx.save();
          ctx.strokeStyle = rp.color;
          ctx.globalAlpha = Math.max(0, rp.alpha);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Orbital trajectory trails (batched into 3 alpha bands for crisp 60fps performance)
        if (cur.showTrails) {
          for (const body of bodiesRef.current) {
            const len = body.trail.length;
            if (len < 2) continue;
            ctx.save();
            ctx.lineCap = 'round';
            const strokeColor =
              body.type === 'comet'
                ? skin.comet.core
                : body.type === 'wormhole'
                ? skin.wormhole.diskPrimary
                : body.type === 'sun'
                ? skin.sun.mid
                : skin.sky.accent;
            ctx.strokeStyle = strokeColor;

            const bands = 3;
            for (let band = 0; band < bands; band += 1) {
              const startIdx = Math.max(1, Math.floor((band / bands) * len));
              const endIdx = Math.min(len, Math.floor(((band + 1) / bands) * len) + 1);
              if (startIdx >= endIdx) continue;
              const ratio = (band + 1) / bands;
              ctx.globalAlpha = body.type === 'comet' ? ratio * 0.72 : ratio * 0.34;
              ctx.lineWidth = body.type === 'comet' ? 1.2 + ratio * 2.2 : 0.8 + ratio * 1.4;
              ctx.beginPath();
              ctx.moveTo(body.trail[startIdx - 1].x, body.trail[startIdx - 1].y);
              for (let k = startIdx; k < endIdx; k += 1) {
                ctx.lineTo(body.trail[k].x, body.trail[k].y);
              }
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // Coalescing preview ring for active focus or rest timer
        if (cur.activePreview) {
          const px = width * 0.5;
          const py = height * 0.44;
          const pr = 56;
          ctx.save();
          ctx.strokeStyle = isRest
            ? 'rgba(167, 139, 250, 0.22)'
            : 'rgba(148, 163, 184, 0.2)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = isRest ? '#A78BFA' : skin.sky.accent;
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(
            px,
            py,
            pr,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * Math.max(0.015, cur.activePreview.progress)
          );
          ctx.stroke();
          ctx.restore();
        }

        // Draw all physical celestial bodies using the active skin
        for (const body of bodiesRef.current) {
          const isSelected = Boolean(body.sessionId && body.sessionId === cur.selectedSessionId);
          const isHovered = body.id === hoveredIdRef.current;
          drawCelestialBody(ctx, body, t, isSelected, isHovered, skin);

          // Compact clean floating label on hovered or selected body
          if ((isSelected || isHovered) && body.sessionId) {
            ctx.save();
            const label =
              body.label.length > 32 ? `${body.label.slice(0, 31)}…` : body.label;
            ctx.font = '500 12px "DM Sans", ui-sans-serif, sans-serif';
            const textW = ctx.measureText(label).width;
            const boxW = textW + 20;
            const boxH = 26;
            const bx = Math.min(width - boxW - 10, Math.max(10, body.x - boxW / 2));
            const by = Math.max(14, body.y - body.radius - 38);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(bx, by, boxW, boxH, 7);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#F8FAFC';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, bx + boxW / 2, by + boxH / 2 + 0.5);
            ctx.restore();
          }
        }

        // Draw collision sparks
        for (const sp of sparksRef.current) {
          const alpha = Math.max(0, sp.life / sp.maxLife);
          ctx.fillStyle = sp.color;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * alpha + 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Empty sky gentle prompt when no sessions exist yet today
        if (bodiesRef.current.filter((b) => b.sessionId).length === 0 && !cur.activePreview) {
          ctx.save();
          ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
          ctx.font = '500 14px "DM Sans", ui-sans-serif, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            'Complete a focus block to illuminate your gravitational cosmos',
            width / 2,
            height * 0.46
          );
          ctx.restore();
        }

        scheduleNextFrame(performance.now() - frameStartMs);
      };

      rafId = window.requestAnimationFrame(renderFrame);

      return () => {
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timeoutId);
        intersectionObserver.disconnect();
        resizeObserver.disconnect();
      };
    }, []);

    const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const findBodyAt = (x: number, y: number): PhysicsBody | null => {
      for (let i = bodiesRef.current.length - 1; i >= 0; i -= 1) {
        const b = bodiesRef.current[i];
        if (Math.hypot(x - b.x, y - b.y) <= b.radius + 10) {
          return b;
        }
      }
      return null;
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const { x, y } = getCanvasCoords(e);
      const hit = findBodyAt(x, y);
      if (hit) {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          bodyId: hit.id,
          lastX: x,
          lastY: y,
          lastTime: performance.now(),
          moved: false,
        };
        hit.vx = 0;
        hit.vy = 0;
        if (hit.sessionId) {
          const matched = propsRef.current.sessions.find((s) => s.id === hit.sessionId) || null;
          propsRef.current.onSelectSession(matched);
        }
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const { x, y } = getCanvasCoords(e);
      if (dragRef.current) {
        const body = bodiesRef.current.find((b) => b.id === dragRef.current?.bodyId);
        if (body) {
          const now = performance.now();
          const dt = Math.max(0.008, (now - dragRef.current.lastTime) / 1000);
          const dx = x - dragRef.current.lastX;
          const dy = y - dragRef.current.lastY;
          if (Math.hypot(dx, dy) > 2) dragRef.current.moved = true;
          body.x = x;
          body.y = y;
          // Smoothed fling velocity
          body.vx = body.vx * 0.4 + (dx / dt) * 0.6;
          body.vy = body.vy * 0.4 + (dy / dt) * 0.6;
          dragRef.current.lastX = x;
          dragRef.current.lastY = y;
          dragRef.current.lastTime = now;
        }
        return;
      }
      const hovered = findBodyAt(x, y);
      hoveredIdRef.current = hovered ? hovered.id : null;
      e.currentTarget.style.cursor = hovered ? 'grab' : 'default';
    };

    const handlePointerUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
      }
    };

    const completedCount = sessions.filter((s) => s.status === 'completed').length;

    return (
      <div ref={containerRef} className={`relative w-full h-full overflow-hidden ${className}`}>
        <canvas
          ref={canvasRef}
          data-testid="cosmos-physics-canvas"
          data-object-count={completedCount}
          data-gravity={gravityEnabled ? 'on' : 'off'}
          data-phase={phase}
          aria-label={`Interactive gravitational night sky with ${completedCount} celestial objects. Drag any planet or star to slingshot it into orbit.`}
          role="img"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block w-full h-full touch-none select-none"
        />
      </div>
    );
  }
);

CosmosCanvas.displayName = 'CosmosCanvas';
