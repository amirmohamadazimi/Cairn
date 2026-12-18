import type { CelestialType, FocusSession } from '../types/focus';

export interface PhysicsBody {
  id: string;
  sessionId: string | null;
  type: CelestialType | 'comet';
  label: string;
  durationMinutes: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
  radius: number;
  spin: number;
  spinSpeed: number;
  trail: { x: number; y: number }[];
  ttl?: number; // optional lifetime in seconds for temporary comets
}

export interface PhysicsSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface PhysicsConfig {
  gravityEnabled: boolean;
  gravityStrength: number;
  softening: number;
  damping: number;
  restitution: number;
  maxSpeed: number;
  trailLength: number;
}

export const DEFAULT_PHYSICS_CONFIG: PhysicsConfig = {
  gravityEnabled: true,
  gravityStrength: 6200,
  softening: 28,
  damping: 0.9998,
  restitution: 0.97,
  maxSpeed: 290,
  trailLength: 40,
};

const BODY_SPECS: Record<
  CelestialType | 'comet',
  { mass: number; radius: number; spinSpeed: number; sparkColor: string }
> = {
  hypernova: { mass: 185, radius: 42, spinSpeed: 1.05, sparkColor: '#FDE047' },
  galaxy: { mass: 160, radius: 39, spinSpeed: 0.42, sparkColor: '#C4B5FD' },
  pulsar: { mass: 140, radius: 35, spinSpeed: 1.55, sparkColor: '#67E8F9' },
  wormhole: { mass: 120, radius: 34, spinSpeed: 0.95, sparkColor: '#38BDF8' },
  nebula: { mass: 68, radius: 30, spinSpeed: 0.25, sparkColor: '#818CF8' },
  rose_nebula: { mass: 70, radius: 30, spinSpeed: 0.28, sparkColor: '#F472B6' },
  sun: { mass: 88, radius: 25, spinSpeed: 0.45, sparkColor: '#FDBA74' },
  red_sun: { mass: 94, radius: 27, spinSpeed: 0.38, sparkColor: '#F87171' },
  white_dwarf: { mass: 98, radius: 21, spinSpeed: 0.85, sparkColor: '#E0F2FE' },
  jupiter: { mass: 46, radius: 24, spinSpeed: 0.32, sparkColor: '#FDE68A' },
  saturn: { mass: 44, radius: 24, spinSpeed: 0.36, sparkColor: '#FDE68A' },
  venus: { mass: 38, radius: 22, spinSpeed: 0.28, sparkColor: '#FCD34D' },
  red_earth: { mass: 36, radius: 21, spinSpeed: 0.42, sparkColor: '#FB7185' },
  star: { mass: 16, radius: 17, spinSpeed: 0.6, sparkColor: '#FEF08A' },
  blue_dwarf: { mass: 18, radius: 17, spinSpeed: 0.78, sparkColor: '#7DD3FC' },
  meteor: { mass: 9, radius: 11, spinSpeed: 1.1, sparkColor: '#CBD5E1' },
  comet: { mass: 8, radius: 8, spinSpeed: 1.8, sparkColor: '#5EEAD4' },
};

export function getBodyPhysicsSpec(type: CelestialType | 'comet') {
  return BODY_SPECS[type];
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Creates dynamic, crossing elliptical orbits so celestial bodies actively pull,
 * cross paths, and collide with bright elastic ricochets.
 */
export function buildInitialBodies(
  sessions: FocusSession[],
  width: number,
  height: number,
  existingBodies: Map<string, PhysicsBody> = new Map()
): PhysicsBody[] {
  const cx = width * 0.5;
  const cy = height * 0.46;
  const minDim = Math.max(220, Math.min(width, height));

  const ordered = [...sessions].sort((a, b) => {
    const ma = BODY_SPECS[a.celestialType].mass;
    const mb = BODY_SPECS[b.celestialType].mass;
    if (mb !== ma) return mb - ma;
    return a.startedAtMs - b.startedAtMs;
  });

  const primaryMass =
    ordered.length > 0 ? BODY_SPECS[ordered[0].celestialType].mass : 50;

  return ordered.map((session, idx) => {
    const existing = existingBodies.get(session.id);
    if (existing) {
      return {
        ...existing,
        label: session.taskTitle,
        durationMinutes: session.durationMinutes,
      };
    }

    const spec = BODY_SPECS[session.celestialType];
    const seed = hashSeed(session.id);

    if (idx === 0) {
      const offsetAngle = ((seed % 360) * Math.PI) / 180;
      const r0 = ordered.length === 1 ? 0 : minDim * 0.06;
      return {
        id: session.id,
        sessionId: session.id,
        type: session.celestialType,
        label: session.taskTitle,
        durationMinutes: session.durationMinutes,
        x: cx + Math.cos(offsetAngle) * r0,
        y: cy + Math.sin(offsetAngle) * r0,
        vx: -Math.sin(offsetAngle) * 18,
        vy: Math.cos(offsetAngle) * 18,
        mass: spec.mass,
        radius: spec.radius,
        spin: (seed % 628) / 100,
        spinSpeed: spec.spinSpeed,
        trail: [],
      };
    }

    // Place orbiting bodies on intersecting elliptical paths for lively encounters
    const baseRadius = Math.min(
      minDim * 0.34,
      minDim * (0.14 + (idx % 3) * 0.065)
    );
    const angle = (idx * 2.1 + (seed % 100) * 0.01) % (Math.PI * 2);
    const x = cx + Math.cos(angle) * baseRadius;
    const y = cy + Math.sin(angle) * baseRadius * 0.74;

    const orbitalSpeed = Math.min(
      118,
      Math.sqrt(
        (DEFAULT_PHYSICS_CONFIG.gravityStrength * primaryMass) /
          Math.max(60, baseRadius)
      ) * 0.76
    );
    const dir = idx % 2 === 0 ? 1 : -1;
    // Add slight inward radial component so orbits cross and collide naturally
    const inward = 0.24 * orbitalSpeed;
    const vx = -Math.sin(angle) * orbitalSpeed * dir - Math.cos(angle) * inward;
    const vy = Math.cos(angle) * orbitalSpeed * dir - Math.sin(angle) * inward;

    return {
      id: session.id,
      sessionId: session.id,
      type: session.celestialType,
      label: session.taskTitle,
      durationMinutes: session.durationMinutes,
      x,
      y,
      vx,
      vy,
      mass: spec.mass,
      radius: spec.radius,
      spin: (seed % 628) / 100,
      spinSpeed: spec.spinSpeed,
      trail: [],
    };
  });
}

/**
 * Spawns a temporary glowing comet from an edge of the sky aimed right through the cluster.
 */
export function createCometBody(
  width: number,
  height: number,
  id: string,
  randomFn: () => number = Math.random
): PhysicsBody {
  const fromLeft = randomFn() > 0.5;
  const x = fromLeft ? 28 : width - 28;
  const y = height * (0.22 + randomFn() * 0.34);
  const targetX = width * 0.5;
  const targetY = height * 0.46;
  const dx = targetX - x;
  const dy = targetY - y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = 155 + randomFn() * 55;
  const vx = (dx / dist) * speed;
  const vy = (dy / dist) * speed + (randomFn() - 0.5) * 32;
  const spec = BODY_SPECS.comet;
  return {
    id,
    sessionId: null,
    type: 'comet',
    label: 'Passing Comet',
    durationMinutes: 0,
    x,
    y,
    vx,
    vy,
    mass: spec.mass,
    radius: spec.radius,
    spin: 0,
    spinSpeed: spec.spinSpeed,
    trail: [{ x, y }],
    ttl: 14,
  };
}

/**
 * Applies a radial gravitational shockwave impulse outward from (originX, originY).
 */
export function applyGravityPulse(
  bodies: PhysicsBody[],
  originX: number,
  originY: number,
  strength = 105
): void {
  for (const body of bodies) {
    const dx = body.x - originX;
    const dy = body.y - originY;
    const dist = Math.hypot(dx, dy) || 1;
    const falloff = Math.min(1.5, 240 / (dist + 60));
    const impulse = (strength * falloff) / Math.sqrt(Math.max(8, body.mass / 10));
    body.vx += (dx / dist) * impulse * 0.65 - (dy / dist) * impulse * 0.55;
    body.vy += (dy / dist) * impulse * 0.65 + (dx / dist) * impulse * 0.55;
  }
}

/**
 * Pulls all bodies directly inward toward (originX, originY) to trigger a dramatic cosmic collision cascade.
 */
export function triggerCollisionClash(
  bodies: PhysicsBody[],
  originX: number,
  originY: number,
  strength = 125
): void {
  for (const body of bodies) {
    const dx = originX - body.x;
    const dy = originY - body.y;
    const dist = Math.hypot(dx, dy) || 1;
    const impulse = strength / Math.sqrt(Math.max(6, body.mass / 14));
    body.vx += (dx / dist) * impulse;
    body.vy += (dy / dist) * impulse;
  }
}

/**
 * Steps the 2D N-body Newtonian physics simulation forward by `dt` seconds.
 * Returns any newly generated collision sparks so the renderer can draw crisp impacts.
 */
export function stepCosmosPhysics(
  bodies: PhysicsBody[],
  dtSeconds: number,
  width: number,
  height: number,
  config: PhysicsConfig = DEFAULT_PHYSICS_CONFIG,
  draggedBodyId: string | null = null
): PhysicsSpark[] {
  const dt = Math.min(0.05, Math.max(0.001, dtSeconds));
  const sparks: PhysicsSpark[] = [];
  const n = bodies.length;

  // 1. Pairwise Newtonian gravitational attraction F = G * m1 * m2 / (r^2 + eps^2)
  if (config.gravityEnabled && n > 1) {
    const softSq = config.softening * config.softening;
    for (let i = 0; i < n; i += 1) {
      const a = bodies[i];
      for (let j = i + 1; j < n; j += 1) {
        const b = bodies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy + softSq;
        const dist = Math.sqrt(distSq);
        const forceMag = (config.gravityStrength * a.mass * b.mass) / distSq;
        const fx = (forceMag * dx) / dist;
        const fy = (forceMag * dy) / dist;

        if (a.id !== draggedBodyId) {
          a.vx += (fx / a.mass) * dt;
          a.vy += (fy / a.mass) * dt;
        }
        if (b.id !== draggedBodyId) {
          b.vx -= (fx / b.mass) * dt;
          b.vy -= (fy / b.mass) * dt;
        }
      }
    }
  }

  // 2. Gentle central harmonic containment so bodies keep meeting near center
  const cx = width * 0.5;
  const cy = height * 0.46;
  const safeRadiusX = Math.max(120, width * 0.38);
  const safeRadiusY = Math.max(100, height * 0.35);

  for (const body of bodies) {
    body.spin += body.spinSpeed * dt;
    if (body.ttl !== undefined) {
      body.ttl -= dt;
    }

    if (body.id === draggedBodyId) {
      continue;
    }

    const nx = (body.x - cx) / safeRadiusX;
    const ny = (body.y - cy) / safeRadiusY;
    const radialNorm = Math.hypot(nx, ny);
    if (radialNorm > 0.86 && body.type !== 'comet') {
      const pull = (radialNorm - 0.86) * 74;
      body.vx -= (nx / radialNorm) * pull * dt;
      body.vy -= (ny / radialNorm) * pull * dt;
    }

    body.vx *= config.damping;
    body.vy *= config.damping;

    const speed = Math.hypot(body.vx, body.vy);
    if (speed > config.maxSpeed) {
      const ratio = config.maxSpeed / speed;
      body.vx *= ratio;
      body.vy *= ratio;
    } else if (body.type !== 'comet' && speed > 0.1 && speed < 36) {
      // Keep kinetic energy lively so the cosmos never stalls into slow drift
      const boost = 1 + 0.35 * dt;
      body.vx *= boost;
      body.vy *= boost;
    }

    body.x += body.vx * dt;
    body.y += body.vy * dt;

    // Crisp elastic viewport boundaries
    const padX = body.radius + 16;
    const padTop = body.radius + 20;
    const padBottom = body.radius + 78;
    if (body.type !== 'comet') {
      if (body.x < padX) {
        body.x = padX;
        body.vx = Math.abs(body.vx) * 0.86;
      } else if (body.x > width - padX) {
        body.x = width - padX;
        body.vx = -Math.abs(body.vx) * 0.86;
      }
      if (body.y < padTop) {
        body.y = padTop;
        body.vy = Math.abs(body.vy) * 0.86;
      } else if (body.y > height - padBottom) {
        body.y = height - padBottom;
        body.vy = -Math.abs(body.vy) * 0.86;
      }
    }

    const last = body.trail[body.trail.length - 1];
    if (!last || Math.hypot(body.x - last.x, body.y - last.y) >= 4) {
      body.trail.push({ x: body.x, y: body.y });
      const maxLen = body.type === 'comet' ? 28 : config.trailLength;
      if (body.trail.length > maxLen) {
        body.trail.shift();
      }
    }
  }

  // 3. Elastic collision detection & momentum-conserving impulse resolution
  for (let i = 0; i < n; i += 1) {
    const a = bodies[i];
    for (let j = i + 1; j < n; j += 1) {
      const b = bodies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.radius + b.radius + 4;
      const dist = Math.hypot(dx, dy) || 0.001;
      if (dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;

        const invMassA = a.id === draggedBodyId ? 0 : 1 / a.mass;
        const invMassB = b.id === draggedBodyId ? 0 : 1 / b.mass;
        const invSum = invMassA + invMassB;
        if (invSum <= 0) continue;

        a.x -= nx * overlap * (invMassA / invSum);
        a.y -= ny * overlap * (invMassA / invSum);
        b.x += nx * overlap * (invMassB / invSum);
        b.y += ny * overlap * (invMassB / invSum);

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;

        if (velAlongNormal < 0) {
          const impulseMag =
            (-(1 + config.restitution) * velAlongNormal) / invSum;
          const ix = impulseMag * nx;
          const iy = impulseMag * ny;

          a.vx -= ix * invMassA;
          a.vy -= iy * invMassA;
          b.vx += ix * invMassB;
          b.vy += iy * invMassB;

          // Emit luminous burst of impact sparks on every noticeable collision
          if (Math.abs(velAlongNormal) > 4) {
            const hitX = a.x + nx * a.radius;
            const hitY = a.y + ny * a.radius;
            const sparkA = BODY_SPECS[a.type].sparkColor;
            const sparkB = BODY_SPECS[b.type].sparkColor;
            const count = Math.min(12, Math.max(6, Math.round(Math.abs(velAlongNormal) / 14)));
            for (let s = 0; s < count; s += 1) {
              const angle = (s / count) * Math.PI * 2 + Math.atan2(ny, nx);
              const spd = 34 + (s % 4) * 22;
              sparks.push({
                x: hitX,
                y: hitY,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd,
                life: 0.72,
                maxLife: 0.72,
                color: s % 2 === 0 ? sparkA : sparkB,
                size: 2.6,
              });
            }
          }
        }
      }
    }
  }

  return sparks;
}
