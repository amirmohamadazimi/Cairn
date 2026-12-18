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

import {
  ALIEN_SPECIES_META,
  createInitialAliens,
  stepAliens,
  triggerAlienSpeakAndHop,
  type AlienEntity,
  type GoalMoodContext,
} from '../utils/cosmosAliens';

export interface CosmosCanvasHandle {
  launchComet: () => void;
  triggerPulse: () => void;
  triggerClash: () => void;
  resetOrbits: () => void;
  nudgeAlien: () => void;
}

interface CosmosCanvasProps {
  sessions: FocusSession[];
  selectedSessionId: string | null;
  onSelectSession: (session: FocusSession | null) => void;
  gravityEnabled: boolean;
  showTrails: boolean;
  aliensEnabled?: boolean;
  goalContext?: GoalMoodContext;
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

    case 'blue_dwarf': {
      const shimmer = 1 + 0.09 * Math.sin(t * 3.1 + spin);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.1 * shimmer);
      glow.addColorStop(0, 'rgba(186, 230, 253, 0.8)');
      glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.35)');
      glow.addColorStop(1, 'rgba(2, 132, 199, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.1 * shimmer, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(spin * 0.7);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.65)';
      const d = r * 0.82;
      ctx.beginPath();
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        ctx.lineTo(Math.cos(a + Math.PI / 4) * d * 0.24, Math.sin(a + Math.PI / 4) * d * 0.24);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const grad = ctx.createLinearGradient(-r, -r, r, r);
      grad.addColorStop(0, '#F0F9FF');
      grad.addColorStop(1, '#0284C7');
      ctx.fillStyle = grad;
      ctx.beginPath();
      const inner = r * 0.22;
      ctx.moveTo(0, -r * shimmer);
      ctx.quadraticCurveTo(inner, -inner, r * shimmer, 0);
      ctx.quadraticCurveTo(inner, inner, 0, r * shimmer);
      ctx.quadraticCurveTo(-inner, inner, -r * shimmer, 0);
      ctx.quadraticCurveTo(-inner, -inner, 0, -r * shimmer);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'red_sun': {
      const pulse = 1 + 0.06 * Math.sin(t * 2.3 + spin);
      const glow = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 2.35 * pulse);
      glow.addColorStop(0, 'rgba(239, 68, 68, 0.62)');
      glow.addColorStop(0.5, 'rgba(220, 38, 38, 0.3)');
      glow.addColorStop(1, 'rgba(127, 29, 29, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.35 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(spin * 0.5);
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        const inner = r + 3;
        const outer = i % 2 === 0 ? r + 12 : r + 7;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(252, 165, 165, 0.92)' : 'rgba(239, 68, 68, 0.62)';
        ctx.lineWidth = i % 2 === 0 ? 2 : 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
      }
      ctx.restore();

      const fill = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.08, 0, 0, r);
      fill.addColorStop(0, '#FEE2E2');
      fill.addColorStop(0.35, '#EF4444');
      fill.addColorStop(1, '#991B1B');
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Sunspot patches
      ctx.fillStyle = 'rgba(69, 10, 10, 0.6)';
      ctx.beginPath();
      ctx.arc(Math.sin(spin * 0.8) * r * 0.35, r * 0.16, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-Math.cos(spin * 0.7) * r * 0.28, -r * 0.24, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'white_dwarf': {
      const pulse = 1 + 0.08 * Math.sin(t * 4.2);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.55 * pulse);
      glow.addColorStop(0, 'rgba(248, 250, 252, 0.92)');
      glow.addColorStop(0.38, 'rgba(56, 189, 248, 0.42)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.55 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 2.1, 0);
      ctx.lineTo(r * 2.1, 0);
      ctx.moveTo(0, -r * 2.1);
      ctx.lineTo(0, r * 2.1);
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'red_earth': {
      const glow = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 1.65);
      glow.addColorStop(0, 'rgba(220, 38, 38, 0.36)');
      glow.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();

      const base = ctx.createLinearGradient(-r, -r, r, r);
      base.addColorStop(0, '#FB7185');
      base.addColorStop(0.5, '#B91C1C');
      base.addColorStop(1, '#450A0A');
      ctx.fillStyle = base;
      ctx.fillRect(-r, -r, r * 2, r * 2);

      // Rotating rust continents / canyons
      const drift = Math.sin(spin * 0.6) * r * 0.28;
      ctx.fillStyle = 'rgba(234, 88, 12, 0.68)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.25 + drift, -r * 0.12, r * 0.52, r * 0.36, 0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(127, 29, 29, 0.72)';
      ctx.beginPath();
      ctx.ellipse(r * 0.22 + drift, r * 0.24, r * 0.48, r * 0.22, -0.25, 0, Math.PI * 2);
      ctx.fill();

      // Polar ice caps
      ctx.fillStyle = 'rgba(254, 242, 242, 0.88)';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.92, r * 0.55, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(254, 226, 226, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.96, r * 0.4, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();

      const shade = ctx.createRadialGradient(-r * 0.35, -r * 0.3, r * 0.2, 0, 0, r * 1.1);
      shade.addColorStop(0, 'rgba(255,255,255,0)');
      shade.addColorStop(1, 'rgba(15, 23, 42, 0.42)');
      ctx.fillStyle = shade;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();

      // Orbiting dusty moon
      const mx = Math.cos(spin * 1.5) * r * 1.45;
      const my = Math.sin(spin * 1.5) * r * 0.42;
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'venus': {
      const glow = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 1.72);
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.4)');
      glow.addColorStop(1, 'rgba(217, 119, 6, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.72, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();

      const base = ctx.createLinearGradient(-r, -r, r, r);
      base.addColorStop(0, '#FEF3C7');
      base.addColorStop(0.55, '#F59E0B');
      base.addColorStop(1, '#92400E');
      ctx.fillStyle = base;
      ctx.fillRect(-r, -r, r * 2, r * 2);

      // Swirling golden sulfuric cloud bands
      ctx.rotate(-0.3);
      const shift = Math.sin(spin * 0.9) * r * 0.25;
      ctx.fillStyle = 'rgba(254, 243, 199, 0.56)';
      ctx.fillRect(-r * 1.4 + shift, -r * 0.65, r * 2.8, r * 0.3);
      ctx.fillStyle = 'rgba(180, 83, 9, 0.45)';
      ctx.fillRect(-r * 1.4 - shift, -r * 0.08, r * 2.8, r * 0.34);
      ctx.fillStyle = 'rgba(253, 230, 138, 0.52)';
      ctx.fillRect(-r * 1.4 + shift * 0.6, r * 0.42, r * 2.8, r * 0.24);

      const shade = ctx.createRadialGradient(-r * 0.35, -r * 0.3, r * 0.15, 0, 0, r * 1.12);
      shade.addColorStop(0, 'rgba(255,255,255,0)');
      shade.addColorStop(1, 'rgba(69, 26, 3, 0.4)');
      ctx.fillStyle = shade;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();

      ctx.strokeStyle = 'rgba(254, 243, 199, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'saturn': {
      const glow = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 1.8);
      glow.addColorStop(0, 'rgba(253, 230, 138, 0.34)');
      glow.addColorStop(1, 'rgba(253, 230, 138, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Back half of double rings
      ctx.save();
      ctx.rotate(-0.36);
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.62)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.98, r * 0.46, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.68)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.58, r * 0.35, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.clip();
      const fill = ctx.createLinearGradient(-r, -r, r, r);
      fill.addColorStop(0, '#FEF9C3');
      fill.addColorStop(0.55, '#F59E0B');
      fill.addColorStop(1, '#78350F');
      ctx.fillStyle = fill;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(180, 83, 9, 0.42)';
      ctx.fillRect(-r, -r * 0.16, r * 2, r * 0.22);
      ctx.fillStyle = 'rgba(254, 243, 199, 0.42)';
      ctx.fillRect(-r, r * 0.18, r * 2, r * 0.18);
      ctx.restore();

      // Front half of double rings
      ctx.save();
      ctx.rotate(-0.36);
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.9)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.98, r * 0.46, 0, 0, Math.PI);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.58, r * 0.35, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'rose_nebula': {
      const pulse = 1 + 0.06 * Math.sin(t * 1.5 + spin);
      const glow = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.95 * pulse);
      glow.addColorStop(0, 'rgba(251, 113, 133, 0.56)');
      glow.addColorStop(0.5, 'rgba(236, 72, 153, 0.28)');
      glow.addColorStop(1, 'rgba(136, 19, 55, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.95 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(spin * 0.42);
      ctx.fillStyle = 'rgba(236, 72, 153, 0.42)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.24, r * 0.1, r * 1.05, r * 0.56, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(251, 113, 133, 0.46)';
      ctx.beginPath();
      ctx.ellipse(r * 0.22, -r * 0.14, r * 0.98, r * 0.52, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.95, r * 0.3);
      ctx.bezierCurveTo(-r * 0.3, -r * 0.6, r * 0.3, r * 0.6, r * 0.95, -r * 0.3);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#FFF1F2';
      ctx.beginPath();
      ctx.arc(-r * 0.14, -r * 0.05, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(r * 0.28, r * 0.16, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'pulsar': {
      const pulse = 1 + 0.08 * Math.sin(t * 4.5 + spin);
      const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.15 * pulse);
      glow.addColorStop(0, 'rgba(103, 232, 249, 0.62)');
      glow.addColorStop(0.45, 'rgba(99, 102, 241, 0.3)');
      glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.15 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(spin * 0.65);
      // Relativistic twin jets
      const jetGradTop = ctx.createLinearGradient(0, 0, 0, -r * 2.2);
      jetGradTop.addColorStop(0, 'rgba(207, 250, 254, 0.9)');
      jetGradTop.addColorStop(1, 'rgba(103, 232, 249, 0)');
      ctx.fillStyle = jetGradTop;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.2);
      ctx.lineTo(-r * 0.32, -r * 2.15);
      ctx.lineTo(r * 0.32, -r * 2.15);
      ctx.closePath();
      ctx.fill();

      const jetGradBot = ctx.createLinearGradient(0, 0, 0, r * 2.2);
      jetGradBot.addColorStop(0, 'rgba(199, 210, 254, 0.85)');
      jetGradBot.addColorStop(1, 'rgba(99, 102, 241, 0)');
      ctx.fillStyle = jetGradBot;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.2);
      ctx.lineTo(-r * 0.32, r * 2.15);
      ctx.lineTo(r * 0.32, r * 2.15);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.48, r * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#ECFEFF';
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'galaxy': {
      const glow = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r * 2.05);
      glow.addColorStop(0, 'rgba(254, 249, 195, 0.65)');
      glow.addColorStop(0.45, 'rgba(167, 139, 250, 0.32)');
      glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.05, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(-0.32);
      ctx.scale(1, 0.62);
      ctx.rotate(spin * 0.55);

      const armColors = ['#C4B5FD', '#F472B6', '#67E8F9', '#FDE68A'];
      for (let arm = 0; arm < 4; arm += 1) {
        ctx.save();
        ctx.rotate((arm * Math.PI) / 2);
        ctx.strokeStyle = armColors[arm];
        ctx.globalAlpha = 0.78;
        ctx.lineWidth = arm < 2 ? 4.2 : 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= 18; i += 1) {
          const frac = i / 18;
          const ang = frac * 2.5;
          const rad = frac * r * 1.48;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.44, r * 0.3, -0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'hypernova': {
      const pulse = 1 + 0.08 * Math.sin(t * 2.8 + spin);
      const glow = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 2.4 * pulse);
      glow.addColorStop(0, 'rgba(254, 240, 138, 0.78)');
      glow.addColorStop(0.42, 'rgba(34, 211, 238, 0.4)');
      glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.4 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Orbiting Dyson-inspired halo rings
      ctx.save();
      ctx.rotate(spin * 0.85);
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.56, r * 0.46, -0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(-spin * 0.6);
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.48, r * 0.44, 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Radiant 8-point supernova core
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4 + spin * 0.25;
        const rad = i % 2 === 0 ? r * 1.05 * pulse : r * 0.36;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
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

function drawAlienTrail(ctx: CanvasRenderingContext2D, alien: AlienEntity) {
  const len = alien.trail.length;
  if (len < 2) return;
  const meta = ALIEN_SPECIES_META[alien.species];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = meta.accent;
  ctx.globalAlpha = alien.traveling ? 0.34 : 0.16;
  ctx.lineWidth = alien.traveling ? 2.2 : 1.3;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(alien.trail[0].x, alien.trail[0].y);
  for (let i = 1; i < len; i += 1) {
    ctx.lineTo(alien.trail[i].x, alien.trail[i].y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawAlienEntity(
  ctx: CanvasRenderingContext2D,
  alien: AlienEntity,
  t: number,
  isHovered: boolean
) {
  const meta = ALIEN_SPECIES_META[alien.species];
  const blink = alien.blinkTimer < 0;
  const bob = Math.sin(t * 3.4 + alien.phase) * 2.6;
  const s = alien.scale;

  ctx.save();
  ctx.translate(alien.x, alien.y + bob);

  if (isHovered) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, 22 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.scale(alien.facing * s, s);

  switch (alien.species) {
    case 'blobtopus': {
      // Squiggly tentacles underneath
      ctx.strokeStyle = meta.secondary;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i += 1) {
        const sway = Math.sin(t * 6.5 + i * 1.1 + alien.phase) * 4;
        ctx.beginPath();
        ctx.moveTo(i * 4.5, 6);
        ctx.quadraticCurveTo(i * 5 + sway, 13, i * 4.2 - sway * 0.5, 19);
        ctx.stroke();
      }
      // Squishy dome body
      ctx.fillStyle = meta.primary;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      // Three mismatched weird eyes
      const eyes: [number, number, number][] = [
        [-4.5, -2.5, 2.7],
        [1, -5, 3.1],
        [6, -1.5, 2.3],
      ];
      for (const [ex, ey, er] of eyes) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(ex, ey, er, blink ? 0.6 : er, 0, 0, Math.PI * 2);
        ctx.fill();
        if (!blink) {
          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.arc(ex + 0.8, ey, er * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'tri_saucer': {
      // Subtle abduction beam when traveling
      if (alien.traveling) {
        const beam = ctx.createLinearGradient(0, 4, 0, 26);
        beam.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
        beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(-6, 5);
        ctx.lineTo(6, 5);
        ctx.lineTo(13, 26);
        ctx.lineTo(-13, 26);
        ctx.closePath();
        ctx.fill();
      }
      // Glass dome with tiny green weird pilot
      ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, -3, 7.5, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = meta.primary;
      ctx.beginPath();
      ctx.arc(0, -5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      if (!blink) {
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(-1.8, -5.5, 0.9, 0, Math.PI * 2);
        ctx.arc(0, -6.5, 0.9, 0, Math.PI * 2);
        ctx.arc(1.8, -5.5, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      // Metallic saucer hull
      ctx.fillStyle = meta.secondary;
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Blinking rim lights
      for (let i = -1; i <= 1; i += 1) {
        ctx.fillStyle = Math.sin(t * 9 + i * 2) > 0 ? '#FEF08A' : '#38BDF8';
        ctx.beginPath();
        ctx.arc(i * 6.8, 2.2, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'space_noodle': {
      // Accordion glowing cosmic worm body
      for (let seg = 4; seg >= 0; seg -= 1) {
        const sx = -seg * 5.6;
        const sy = Math.sin(t * 6.2 + seg * 0.9 + alien.phase) * 3.4;
        const rad = Math.max(2.8, 6.2 - seg * 0.72);
        ctx.fillStyle = seg % 2 === 0 ? meta.primary : meta.secondary;
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      // Goofy antennae
      ctx.strokeStyle = meta.accent;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(2, -5);
      ctx.lineTo(5, -13);
      ctx.moveTo(-2, -5);
      ctx.lineTo(-4, -12);
      ctx.stroke();
      ctx.fillStyle = meta.accent;
      ctx.beginPath();
      ctx.arc(5, -13, 1.9, 0, Math.PI * 2);
      ctx.arc(-4, -12, 1.7, 0, Math.PI * 2);
      ctx.fill();
      // Big goofy eye
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(2.8, -1.5, blink ? 0.8 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      if (!blink) {
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(3.6, -1.5, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'eyeball_crown': {
      // Tiny fluttering wing-fins
      const flap = Math.sin(t * 11 + alien.phase) * 5;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.75)';
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.quadraticCurveTo(-20, -9 + flap, -17, 5 + flap * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.quadraticCurveTo(20, -9 - flap, 17, 5 - flap * 0.4);
      ctx.closePath();
      ctx.fill();
      // Floating eyeball
      ctx.fillStyle = meta.primary;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 9.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Iris & pupil
      if (blink) {
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.lineTo(5, 0);
        ctx.stroke();
      } else {
        ctx.fillStyle = meta.accent;
        ctx.beginPath();
        ctx.arc(1.8, 0, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(2.5, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0.5, -1.6, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crooked tiny brass crown
      ctx.save();
      ctx.translate(-1, -10.5);
      ctx.rotate(-0.18);
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.moveTo(-5.5, 2);
      ctx.lineTo(-6, -4);
      ctx.lineTo(-2, -1);
      ctx.lineTo(0, -6);
      ctx.lineTo(2, -1);
      ctx.lineTo(6, -4);
      ctx.lineTo(5.5, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'void_axolotl':
    default: {
      // Spiky magenta gill frills
      ctx.strokeStyle = meta.secondary;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-8, -3);
      ctx.lineTo(-14, -7);
      ctx.moveTo(-9, 1);
      ctx.lineTo(-15, 1);
      ctx.moveTo(-8, 5);
      ctx.lineTo(-14, 8);
      ctx.stroke();
      // Cute weird floating head + wiggly tail
      ctx.fillStyle = meta.primary;
      ctx.beginPath();
      ctx.ellipse(-9, 3, 7, 3.2, 0.25 + Math.sin(t * 7) * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Mischievous glowing eyes & tiny grin
      ctx.fillStyle = blink ? meta.secondary : meta.accent;
      ctx.beginPath();
      ctx.arc(-2.5, -1.8, blink ? 0.8 : 2.1, 0, Math.PI * 2);
      ctx.arc(4.8, -1.8, blink ? 0.8 : 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(1.2, 1.8, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function drawAlienSpeechBubble(
  ctx: CanvasRenderingContext2D,
  alien: AlienEntity,
  width: number,
  height: number
) {
  if (!alien.speech || alien.speechTimer <= 0) return;
  const meta = ALIEN_SPECIES_META[alien.species];
  const fade = Math.min(1, alien.speechTimer / 0.6, (alien.speechMaxTimer - alien.speechTimer) / 0.22 + 0.25);

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, fade));
  ctx.font = '500 12px "DM Sans", ui-sans-serif, sans-serif';

  // Wrap text to max ~205px inside bubble
  const maxTextWidth = 205;
  const words = alien.speech.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxTextWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  const longest = lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
  const nameLabel = meta.name.toUpperCase();
  ctx.font = '700 9px "DM Sans", ui-sans-serif, sans-serif';
  const nameWidth = ctx.measureText(nameLabel).width;
  const boxW = Math.max(longest, nameWidth) + 24;
  const lineH = 16;
  const boxH = 22 + lines.length * lineH;

  // Position cleanly above the alien and clamp inside canvas safe zone
  let bx = alien.x - boxW / 2;
  let by = alien.y - 28 * alien.scale - boxH - 8;
  const safeTop = 58;
  const safeBottom = Math.max(safeTop + boxH + 20, height - (width < 640 ? 345 : 210));
  if (by < safeTop) {
    by = Math.min(safeBottom - boxH, alien.y + 26 * alien.scale + 8);
  }
  bx = Math.min(width - boxW - 12, Math.max(12, bx));
  by = Math.max(safeTop, Math.min(safeBottom - boxH, by));

  // Bubble container
  ctx.fillStyle = 'rgba(9, 14, 28, 0.94)';
  ctx.strokeStyle = meta.accent;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 11);
  ctx.fill();
  ctx.stroke();

  // Tiny pointer tail pointing toward alien
  const tailX = Math.min(bx + boxW - 14, Math.max(bx + 14, alien.x));
  const belowAlien = by > alien.y;
  ctx.fillStyle = 'rgba(9, 14, 28, 0.94)';
  ctx.beginPath();
  if (belowAlien) {
    ctx.moveTo(tailX - 5, by);
    ctx.lineTo(tailX, by - 7);
    ctx.lineTo(tailX + 5, by);
  } else {
    ctx.moveTo(tailX - 5, by + boxH);
    ctx.lineTo(tailX, by + boxH + 7);
    ctx.lineTo(tailX + 5, by + boxH);
  }
  ctx.closePath();
  ctx.fill();

  // Alien name + quip copy
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '700 9px "DM Sans", ui-sans-serif, sans-serif';
  ctx.fillStyle = meta.accent;
  ctx.fillText(nameLabel, bx + 12, by + 7);

  ctx.font = '500 12px "DM Sans", ui-sans-serif, sans-serif';
  ctx.fillStyle = '#F8FAFC';
  lines.forEach((line, idx) => {
    ctx.fillText(line, bx + 12, by + 20 + idx * lineH);
  });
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
      aliensEnabled = true,
      goalContext = {
        completedMinutes: 0,
        dailyGoalMinutes: 120,
        dailyGoalsTotal: 0,
        dailyGoalsDone: 0,
        currentStreak: 0,
      },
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
    const aliensRef = useRef<AlienEntity[]>([]);
    const alienSpeechStateRef = useRef<{ nextAutoSpeechIn: number }>({ nextAutoSpeechIn: 4.5 });
    const sparksRef = useRef<PhysicsSpark[]>([]);
    const ripplesRef = useRef<RippleWave[]>([]);
    const starsRef = useRef<BgStar[]>(createStarfield(64));
    const sizeRef = useRef<{ width: number; height: number }>({ width: 1200, height: 620 });

    const hoveredIdRef = useRef<string | null>(null);
    const hoveredAlienIdRef = useRef<string | null>(null);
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
      aliensEnabled,
      goalContext,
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
      aliensEnabled,
      goalContext,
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
        nudgeAlien: () => {
          const { width, height } = sizeRef.current;
          if (aliensRef.current.length === 0) {
            aliensRef.current = createInitialAliens(width, height, bodiesRef.current);
          }
          const picked =
            aliensRef.current[Math.floor(Math.random() * aliensRef.current.length)];
          if (picked) {
            triggerAlienSpeakAndHop(
              picked,
              aliensRef.current,
              bodiesRef.current,
              width,
              height,
              propsRef.current.goalContext
            );
          }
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
          for (const a of aliensRef.current) {
            a.x *= sx;
            a.y *= sy;
          }
        }
        if (aliensRef.current.length === 0) {
          aliensRef.current = createInitialAliens(width, height, bodiesRef.current);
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

          // Step weird traveling aliens among the celestials
          if (cur.aliensEnabled) {
            if (aliensRef.current.length === 0) {
              aliensRef.current = createInitialAliens(width, height, bodiesRef.current);
            }
            stepAliens(
              aliensRef.current,
              bodiesRef.current,
              dt,
              width,
              height,
              cur.goalContext,
              alienSpeechStateRef.current
            );
          }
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

        // Draw weird traveling aliens & goal-aware speech bubbles above the sky
        if (cur.aliensEnabled && aliensRef.current.length > 0) {
          for (const alien of aliensRef.current) {
            drawAlienTrail(ctx, alien);
          }
          for (const alien of aliensRef.current) {
            drawAlienEntity(ctx, alien, t, alien.id === hoveredAlienIdRef.current);
          }
          for (const alien of aliensRef.current) {
            drawAlienSpeechBubble(ctx, alien, width, height);
          }
        }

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

    const findAlienAt = (x: number, y: number): AlienEntity | null => {
      if (!propsRef.current.aliensEnabled) return null;
      for (let i = aliensRef.current.length - 1; i >= 0; i -= 1) {
        const a = aliensRef.current[i];
        if (Math.hypot(x - a.x, y - a.y) <= 24 * a.scale) {
          return a;
        }
      }
      return null;
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const { x, y } = getCanvasCoords(e);
      const hitAlien = findAlienAt(x, y);
      if (hitAlien) {
        const { width, height } = sizeRef.current;
        triggerAlienSpeakAndHop(
          hitAlien,
          aliensRef.current,
          bodiesRef.current,
          width,
          height,
          propsRef.current.goalContext
        );
        return;
      }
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
      const hoveredAlien = findAlienAt(x, y);
      hoveredAlienIdRef.current = hoveredAlien ? hoveredAlien.id : null;
      const hovered = hoveredAlien ? null : findBodyAt(x, y);
      hoveredIdRef.current = hovered ? hovered.id : null;
      e.currentTarget.style.cursor = hoveredAlien ? 'pointer' : hovered ? 'grab' : 'default';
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
