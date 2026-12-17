import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGravityPulse,
  buildInitialBodies,
  createCometBody,
  DEFAULT_PHYSICS_CONFIG,
  stepCosmosPhysics,
  triggerCollisionClash,
  type PhysicsBody,
} from './cosmosPhysics';
import { CELESTIAL_SKINS } from './celestialSkins';
import type { FocusSession } from '../types/focus';

function makeBody(partial: Partial<PhysicsBody> & { id: string }): PhysicsBody {
  return {
    sessionId: partial.id,
    type: 'star',
    label: 'Test',
    durationMinutes: 25,
    x: 200,
    y: 200,
    vx: 0,
    vy: 0,
    mass: 20,
    radius: 16,
    spin: 0,
    spinSpeed: 0.5,
    trail: [],
    ...partial,
  };
}

test('Newtonian gravity pulls two separated bodies toward each other', () => {
  const sun = makeBody({ id: 'a', type: 'sun', x: 300, y: 240, mass: 90, radius: 24 });
  const star = makeBody({ id: 'b', type: 'star', x: 480, y: 240, mass: 15, radius: 16 });

  stepCosmosPhysics([sun, star], 0.05, 800, 500, DEFAULT_PHYSICS_CONFIG);

  // Sun accelerates gently right (+vx), star accelerates more strongly left (-vx)
  assert.ok(sun.vx > 0, 'Sun should accelerate toward star');
  assert.ok(star.vx < 0, 'Star should accelerate toward sun');
  assert.ok(Math.abs(star.vx) > Math.abs(sun.vx), 'Lighter star should accelerate more than heavier sun');
});

test('disabling gravity prevents gravitational acceleration between bodies', () => {
  const a = makeBody({ id: 'a', x: 300, y: 240, mass: 90 });
  const b = makeBody({ id: 'b', x: 420, y: 240, mass: 15 });

  stepCosmosPhysics([a, b], 0.05, 800, 500, {
    ...DEFAULT_PHYSICS_CONFIG,
    gravityEnabled: false,
  });

  assert.equal(a.vx, 0);
  assert.equal(b.vx, 0);
});

test('elastic collision separates overlapping bodies and reverses approaching velocities with sparks', () => {
  const left = makeBody({ id: 'left', x: 300, y: 250, vx: 60, vy: 0, mass: 30, radius: 20 });
  const right = makeBody({ id: 'right', x: 325, y: 250, vx: -60, vy: 0, mass: 30, radius: 20 });

  const sparks = stepCosmosPhysics([left, right], 0.016, 800, 500, {
    ...DEFAULT_PHYSICS_CONFIG,
    gravityEnabled: false,
  });

  assert.ok(left.vx < 0, 'Left body should bounce left');
  assert.ok(right.vx > 0, 'Right body should bounce right');
  assert.ok(right.x - left.x >= left.radius + right.radius, 'Bodies should no longer overlap');
  assert.ok(sparks.length >= 6, 'Noticeable collision should emit rich spark burst');
});

test('buildInitialBodies anchors heaviest session near center and gives lighter bodies orbital motion', () => {
  const sessions: FocusSession[] = [
    {
      id: 's-star',
      taskTitle: 'Quick review',
      tags: ['Deep Work'],
      durationMinutes: 15,
      targetMinutes: 15,
      status: 'completed',
      celestialType: 'star',
      dateKey: '2026-12-14',
      startedAtMs: 1000,
    },
    {
      id: 's-wormhole',
      taskTitle: 'Deep architecture',
      tags: ['Deep Work'],
      durationMinutes: 90,
      targetMinutes: 90,
      status: 'completed',
      celestialType: 'wormhole',
      dateKey: '2026-12-14',
      startedAtMs: 2000,
    },
  ];

  const bodies = buildInitialBodies(sessions, 1000, 600);
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0].type, 'wormhole');
  const orbiterSpeed = Math.hypot(bodies[1].vx, bodies[1].vy);
  assert.ok(orbiterSpeed > 15, 'Orbiting star should have non-zero tangential orbital speed');
});

test('createCometBody, applyGravityPulse, and triggerCollisionClash inject kinetic energy safely', () => {
  const comet = createCometBody(1000, 600, 'comet_1', () => 0.7);
  assert.equal(comet.type, 'comet');
  assert.ok(Math.hypot(comet.vx, comet.vy) > 50);

  const stationary = makeBody({ id: 'p1', x: 520, y: 300, vx: 0, vy: 0 });
  applyGravityPulse([stationary], 400, 300, 90);
  assert.ok(Math.hypot(stationary.vx, stationary.vy) > 10);

  const outer = makeBody({ id: 'p2', x: 700, y: 300, vx: 0, vy: 0 });
  triggerCollisionClash([outer], 400, 300, 120);
  assert.ok(outer.vx < -20, 'Collision clash should accelerate body inward toward origin');
});

test('CELESTIAL_SKINS provides 5 distinct skins with full palettes', () => {
  assert.equal(CELESTIAL_SKINS.length, 5);
  const ids = new Set(CELESTIAL_SKINS.map((s) => s.id));
  assert.equal(ids.size, 5);
  for (const skin of CELESTIAL_SKINS) {
    assert.ok(skin.name.length > 0);
    assert.equal(skin.jupiter.bands.length, 5);
  }
});
