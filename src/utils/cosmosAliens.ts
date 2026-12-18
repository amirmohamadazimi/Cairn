import type { PhysicsBody } from './cosmosPhysics';

export type AlienSpecies =
  | 'blobtopus'
  | 'tri_saucer'
  | 'space_noodle'
  | 'eyeball_crown'
  | 'void_axolotl';

export type GoalProgressTier =
  | 'zero'
  | 'low'
  | 'mid'
  | 'close'
  | 'met'
  | 'overachiever';

export interface GoalMoodContext {
  completedMinutes: number;
  dailyGoalMinutes: number;
  dailyGoalsTotal: number;
  dailyGoalsDone: number;
  currentStreak: number;
}

export interface AlienEntity {
  id: string;
  species: AlienSpecies;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetBodyId: string | null;
  targetX: number;
  targetY: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitSpeed: number;
  dwellTimer: number; // seconds left orbiting current planet before hopping
  traveling: boolean;
  scale: number;
  phase: number;
  blinkTimer: number;
  speech: string | null;
  speechTimer: number;
  speechMaxTimer: number;
  trail: { x: number; y: number }[];
  facing: 1 | -1;
}

export const ALIEN_SPECIES_META: Record<
  AlienSpecies,
  { name: string; primary: string; secondary: string; accent: string }
> = {
  blobtopus: {
    name: 'Gloop',
    primary: '#34D399',
    secondary: '#059669',
    accent: '#FEF08A',
  },
  tri_saucer: {
    name: 'Zorb-7',
    primary: '#A3E635',
    secondary: '#64748B',
    accent: '#38BDF8',
  },
  space_noodle: {
    name: 'Wriggle',
    primary: '#F472B6',
    secondary: '#C084FC',
    accent: '#FDE047',
  },
  eyeball_crown: {
    name: 'Oculus',
    primary: '#FEFCE8',
    secondary: '#F59E0B',
    accent: '#F43F5E',
  },
  void_axolotl: {
    name: 'Mochi-X',
    primary: '#C4B5FD',
    secondary: '#EC4899',
    accent: '#5EEAD4',
  },
};

const ALIEN_ROSTER: readonly { id: string; species: AlienSpecies; scale: number }[] = [
  { id: 'alien-gloop', species: 'blobtopus', scale: 1.05 },
  { id: 'alien-zorb', species: 'tri_saucer', scale: 1.0 },
  { id: 'alien-wriggle', species: 'space_noodle', scale: 0.96 },
  { id: 'alien-oculus', species: 'eyeball_crown', scale: 0.94 },
  { id: 'alien-mochi', species: 'void_axolotl', scale: 0.98 },
];

const QUIPS_BY_TIER: Record<GoalProgressTier, readonly string[]> = {
  zero: [
    '0m today? Bold strategy, carbon unit.',
    'My tentacles are growing moss waiting.',
    'Start 15m before I abduct your snacks.',
    'Even meteors did more than this today.',
    'Press Start. I dare your prefrontal cortex.',
    'This sky is suspiciously nap-shaped.',
  ],
  low: [
    'Tiny spark! Still hotter than space dust.',
    'Nice start—don’t wander off to cat videos.',
    'Half-orbit energy. Feed the sun more minutes!',
    'Ooh, momentum! My third eye is tingling.',
    'Respectable launch. Now resist the scroll.',
    'Keep going or I park my saucer on your keyboard.',
  ],
  mid: [
    'Halfway! Your planets are literally vibing.',
    'Warp speed engaged. Keep chewing that task!',
    'Solid focus. You’re out-thinking 80% of moons.',
    'Look at those orbits! Zero excuses now.',
    'Halfway to glory. Hydrate, weird mammal.',
    'My antennae detect dangerous levels of competence.',
  ],
  close: [
    'SO CLOSE I can lick the wormhole. Finish it!',
    'Right on the finish line—don’t fumble now!',
    'One tiny sprint left. Make the stars jealous.',
    'Almost 100%! My eyeballs are sweating.',
    'Goal in sight! Sprint before entropy wins.',
    'Just a few minutes more, legendary biped!',
  ],
  met: [
    '100% crushed! Earthlings aren’t doomed after all.',
    'Daily goal obliterated. Take a cosmic bow!',
    'Promoted from space potato to Star Pilot.',
    'Goal hit! I told the council you were cracked.',
    'Clean win. Rest your squishy brain for a bit.',
    'Peak focus detected. Enjoy the victory orbit!',
  ],
  overachiever: [
    'BRO. Chill. You broke my alien telemetry.',
    'Past the goal?! Go touch some space-grass.',
    'Whoa, hypernova brain! Save some focus for Mars.',
    '150%+? Did you forget what sleep is?',
    'My saucer is overheating just watching you.',
    'Overachiever alert! Bowing all six tentacles.',
  ],
};

const BONUS_ALL_GOALS_QUIPS: readonly string[] = [
  'ALL daily goals checked?! Who even are you.',
  'Checklist wiped clean. Iconic behavior.',
  'Zero goals left undone. The galaxy approves.',
];

const BONUS_STREAK_QUIPS: readonly string[] = [
  'That streak is glowing brighter than a pulsar.',
  'Streak alive! Don’t you dare blink tomorrow.',
  'Multi-day menace. Even Saturn is jealous.',
];

export function getGoalProgressTier(ctx: GoalMoodContext): GoalProgressTier {
  const goal = Math.max(15, ctx.dailyGoalMinutes);
  const mins = Math.max(0, ctx.completedMinutes);
  if (mins <= 0) return 'zero';
  const ratio = mins / goal;
  if (ratio >= 1.5) return 'overachiever';
  if (ratio >= 1) return 'met';
  if (ratio >= 0.85) return 'close';
  if (ratio >= 0.5) return 'mid';
  return 'low';
}

export function pickAlienQuip(
  ctx: GoalMoodContext,
  species: AlienSpecies,
  randomFn: () => number = Math.random
): string {
  const roll = randomFn();
  if (ctx.dailyGoalsTotal > 0 && ctx.dailyGoalsDone >= ctx.dailyGoalsTotal && roll < 0.28) {
    return BONUS_ALL_GOALS_QUIPS[Math.floor(randomFn() * BONUS_ALL_GOALS_QUIPS.length)];
  }
  if (ctx.currentStreak >= 3 && roll > 0.82) {
    return BONUS_STREAK_QUIPS[Math.floor(randomFn() * BONUS_STREAK_QUIPS.length)];
  }
  const tier = getGoalProgressTier(ctx);
  const pool = QUIPS_BY_TIER[tier];
  const line = pool[Math.floor(randomFn() * pool.length)];

  // Tiny species flavor touch occasionally
  if (species === 'tri_saucer' && tier === 'overachiever' && randomFn() < 0.35) {
    return 'BEEP BOOP. Goal smashed past 150%. Unfair.';
  }
  if (species === 'eyeball_crown' && tier === 'zero' && randomFn() < 0.35) {
    return 'I see you staring instead of focusing.';
  }
  return line;
}

export function createInitialAliens(
  width: number,
  height: number,
  bodies: PhysicsBody[],
  randomFn: () => number = Math.random
): AlienEntity[] {
  const safeW = Math.max(320, width);
  const safeH = Math.max(360, height);
  const safeBodies = bodies.filter((b) => b.type !== 'comet');

  return ALIEN_ROSTER.slice(0, 4).map((item, idx) => {
    const host = safeBodies.length > 0 ? safeBodies[idx % safeBodies.length] : null;
    const angle = (idx / 4) * Math.PI * 2 + 0.4;
    const orbitRadius = host ? host.radius + 36 + (idx % 2) * 14 : 90;
    const startX = host
      ? host.x + Math.cos(angle) * orbitRadius
      : safeW * (0.2 + idx * 0.2);
    const startY = host
      ? host.y + Math.sin(angle) * orbitRadius
      : safeH * (0.22 + (idx % 2) * 0.22);

    return {
      id: item.id,
      species: item.species,
      name: ALIEN_SPECIES_META[item.species].name,
      x: Math.min(safeW - 36, Math.max(36, startX)),
      y: Math.min(safeH - 220, Math.max(76, startY)),
      vx: (randomFn() - 0.5) * 40,
      vy: (randomFn() - 0.5) * 30,
      targetBodyId: host ? host.id : null,
      targetX: safeW * (0.2 + randomFn() * 0.6),
      targetY: safeH * (0.2 + randomFn() * 0.38),
      orbitAngle: angle,
      orbitRadius,
      orbitSpeed: (idx % 2 === 0 ? 1 : -1) * (0.85 + randomFn() * 0.5),
      dwellTimer: 3.5 + idx * 2.1,
      traveling: false,
      scale: item.scale,
      phase: idx * 1.4,
      blinkTimer: 1.5 + randomFn() * 3,
      speech: null,
      speechTimer: 0,
      speechMaxTimer: 6.2,
      trail: [],
      facing: idx % 2 === 0 ? 1 : -1,
    };
  });
}

function chooseNextTarget(
  alien: AlienEntity,
  bodies: PhysicsBody[],
  width: number,
  height: number,
  randomFn: () => number
) {
  const candidates = bodies.filter((b) => b.type !== 'comet' && b.id !== alien.targetBodyId);
  if (candidates.length > 0) {
    const picked = candidates[Math.floor(randomFn() * candidates.length)];
    alien.targetBodyId = picked.id;
    alien.orbitRadius = picked.radius + 32 + randomFn() * 26;
    alien.orbitSpeed = (randomFn() < 0.5 ? 1 : -1) * (0.75 + randomFn() * 0.7);
  } else {
    alien.targetBodyId = null;
    alien.targetX = 56 + randomFn() * Math.max(120, width - 112);
    alien.targetY = 82 + randomFn() * Math.max(120, height - 300);
  }
  alien.traveling = true;
  alien.dwellTimer = 4 + randomFn() * 5.5;
}

export function triggerAlienSpeakAndHop(
  alien: AlienEntity,
  allAliens: AlienEntity[],
  bodies: PhysicsBody[],
  width: number,
  height: number,
  goalCtx: GoalMoodContext,
  randomFn: () => number = Math.random
): string {
  // Keep speech bubbles uncluttered (clear old bubbles on others)
  for (const other of allAliens) {
    if (other.id !== alien.id && other.speechTimer > 1.2) {
      other.speechTimer = 0.8;
    }
  }
  const line = pickAlienQuip(goalCtx, alien.species, randomFn);
  alien.speech = line;
  alien.speechMaxTimer = 6.2;
  alien.speechTimer = 6.2;
  chooseNextTarget(alien, bodies, width, height, randomFn);
  // Give a playful launch impulse away from current position
  const angle = randomFn() * Math.PI * 2;
  alien.vx += Math.cos(angle) * 65;
  alien.vy += Math.sin(angle) * 55;
  return line;
}

export function stepAliens(
  aliens: AlienEntity[],
  bodies: PhysicsBody[],
  dt: number,
  width: number,
  height: number,
  goalCtx: GoalMoodContext,
  state: { nextAutoSpeechIn: number },
  randomFn: () => number = Math.random
): void {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const minX = 34;
  const maxX = Math.max(minX + 40, width - 34);
  const minY = 74;
  const bottomReserve = width < 640 ? 345 : 210;
  const maxY = Math.max(minY + 40, height - bottomReserve); // stay comfortably above the floating timer bar

  // Autonomous periodic quip from one random alien
  state.nextAutoSpeechIn -= safeDt;
  const anySpeaking = aliens.some((a) => a.speech && a.speechTimer > 0.2);
  if (state.nextAutoSpeechIn <= 0 && aliens.length > 0 && !anySpeaking) {
    const speaker = aliens[Math.floor(randomFn() * aliens.length)];
    speaker.speech = pickAlienQuip(goalCtx, speaker.species, randomFn);
    speaker.speechMaxTimer = 6.5;
    speaker.speechTimer = 6.5;
    state.nextAutoSpeechIn = 10 + randomFn() * 7;
  }

  for (const alien of aliens) {
    alien.phase += safeDt * 3.1;
    alien.blinkTimer -= safeDt;
    if (alien.blinkTimer <= -0.14) {
      alien.blinkTimer = 2.4 + randomFn() * 3.6;
    }

    if (alien.speechTimer > 0) {
      alien.speechTimer = Math.max(0, alien.speechTimer - safeDt);
      if (alien.speechTimer === 0) alien.speech = null;
    }

    // Locate current target celestial body
    const host = alien.targetBodyId
      ? bodies.find((b) => b.id === alien.targetBodyId) || null
      : null;

    if (!host && alien.targetBodyId) {
      chooseNextTarget(alien, bodies, width, height, randomFn);
    }

    let desiredX = alien.targetX;
    let desiredY = alien.targetY;

    if (host) {
      alien.orbitAngle += alien.orbitSpeed * safeDt;
      desiredX = host.x + Math.cos(alien.orbitAngle) * alien.orbitRadius;
      desiredY = host.y + Math.sin(alien.orbitAngle) * (alien.orbitRadius * 0.78);
    }

    desiredX = Math.min(maxX, Math.max(minX, desiredX));
    desiredY = Math.min(maxY, Math.max(minY, desiredY));

    const dx = desiredX - alien.x;
    const dy = desiredY - alien.y;
    const dist = Math.hypot(dx, dy);

    if (alien.traveling && dist < 24) {
      alien.traveling = false;
    }

    // Steer smoothly toward target with playful wobble
    const accel = alien.traveling ? 4.2 : 2.9;
    const maxSpeed = alien.traveling ? 155 : 96;
    alien.vx += dx * accel * safeDt;
    alien.vy += dy * accel * safeDt;

    // Gentle organic float perpendicular ripple
    alien.vx += Math.sin(alien.phase * 0.7) * 18 * safeDt;
    alien.vy += Math.cos(alien.phase * 0.9) * 14 * safeDt;

    const damping = Math.pow(alien.traveling ? 0.25 : 0.16, safeDt);
    alien.vx *= damping;
    alien.vy *= damping;

    const speed = Math.hypot(alien.vx, alien.vy);
    if (speed > maxSpeed) {
      const s = maxSpeed / speed;
      alien.vx *= s;
      alien.vy *= s;
    }

    alien.x += alien.vx * safeDt;
    alien.y += alien.vy * safeDt;

    // Softly keep inside safe visible sky bounds
    if (alien.x < minX) {
      alien.x = minX;
      alien.vx = Math.abs(alien.vx) * 0.7;
    } else if (alien.x > maxX) {
      alien.x = maxX;
      alien.vx = -Math.abs(alien.vx) * 0.7;
    }
    if (alien.y < minY) {
      alien.y = minY;
      alien.vy = Math.abs(alien.vy) * 0.7;
    } else if (alien.y > maxY) {
      alien.y = maxY;
      alien.vy = -Math.abs(alien.vy) * 0.7;
    }

    if (Math.abs(alien.vx) > 6) {
      alien.facing = alien.vx >= 0 ? 1 : -1;
    }

    // Record compact trail while traveling
    alien.trail.push({ x: alien.x, y: alien.y });
    const maxTrail = alien.traveling ? 18 : 10;
    if (alien.trail.length > maxTrail) {
      alien.trail.splice(0, alien.trail.length - maxTrail);
    }

    // Hop to another celestial body after dwelling for a few seconds
    if (!alien.traveling) {
      alien.dwellTimer -= safeDt;
      if (alien.dwellTimer <= 0) {
        chooseNextTarget(alien, bodies, width, height, randomFn);
      }
    }
  }
}
