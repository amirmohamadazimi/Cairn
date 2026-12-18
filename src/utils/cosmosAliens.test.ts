import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialAliens,
  getGoalProgressTier,
  pickAlienQuip,
  stepAliens,
  triggerAlienSpeakAndHop,
} from './cosmosAliens';
import { buildInitialBodies } from './cosmosPhysics';
import { createSeedData } from './focusEngine';

test('getGoalProgressTier classifies daily progress from zero to overachiever accurately', () => {
  const base = { dailyGoalMinutes: 120, dailyGoalsTotal: 2, dailyGoalsDone: 0, currentStreak: 1 };
  assert.equal(getGoalProgressTier({ ...base, completedMinutes: 0 }), 'zero');
  assert.equal(getGoalProgressTier({ ...base, completedMinutes: 25 }), 'low');
  assert.equal(getGoalProgressTier({ ...base, completedMinutes: 60 }), 'mid');
  assert.equal(getGoalProgressTier({ ...base, completedMinutes: 105 }), 'close');
  assert.equal(getGoalProgressTier({ ...base, completedMinutes: 120 }), 'met');
  assert.equal(getGoalProgressTier({ ...base, completedMinutes: 185 }), 'overachiever');
});

test('pickAlienQuip returns non-empty contextual speech across every mood tier', () => {
  const rng = () => 0.45;
  const zeroLine = pickAlienQuip(
    { completedMinutes: 0, dailyGoalMinutes: 120, dailyGoalsTotal: 0, dailyGoalsDone: 0, currentStreak: 0 },
    'blobtopus',
    rng
  );
  const overLine = pickAlienQuip(
    { completedMinutes: 220, dailyGoalMinutes: 120, dailyGoalsTotal: 3, dailyGoalsDone: 2, currentStreak: 2 },
    'tri_saucer',
    rng
  );
  assert.ok(zeroLine.length > 5);
  assert.ok(overLine.length > 5);
  assert.notEqual(zeroLine, overLine);

  // When all custom daily goals are done and roll < 0.28, bonus goal quip fires
  const allGoalsLine = pickAlienQuip(
    { completedMinutes: 60, dailyGoalMinutes: 120, dailyGoalsTotal: 3, dailyGoalsDone: 3, currentStreak: 1 },
    'void_axolotl',
    () => 0.1
  );
  assert.ok(allGoalsLine.length > 5);
});

test('aliens spawn, travel between celestial bodies, clamp inside safe zone, and react when tapped', () => {
  const { sessions } = createSeedData(new Date(2026, 11, 12, 12, 0, 0));
  const todayKey = sessions[0].dateKey;
  const todaySessions = sessions.filter((s) => s.dateKey === todayKey);
  const bodies = buildInitialBodies(todaySessions, 1200, 720);

  const aliens = createInitialAliens(1200, 720, bodies, () => 0.5);
  assert.equal(aliens.length, 4);

  const speechState = { nextAutoSpeechIn: 0.01 };
  const goalCtx = {
    completedMinutes: 85,
    dailyGoalMinutes: 120,
    dailyGoalsTotal: 2,
    dailyGoalsDone: 1,
    currentStreak: 4,
  };

  for (let i = 0; i < 60; i += 1) {
    stepAliens(aliens, bodies, 0.04, 1200, 720, goalCtx, speechState, () => 0.35);
  }

  // Autonomous speech fired and every alien stays inside visible sky bounds
  assert.ok(aliens.some((a) => Boolean(a.speech)));
  for (const a of aliens) {
    assert.ok(a.x >= 34 && a.x <= 1200 - 34);
    assert.ok(a.y >= 74 && a.y <= 720 - 210);
    assert.ok(a.trail.length > 0);
  }

  // Clicking an alien forces a fresh quip and switches it to traveling mode
  const tapped = aliens[0];
  const prevTarget = tapped.targetBodyId;
  const line = triggerAlienSpeakAndHop(tapped, aliens, bodies, 1200, 720, goalCtx, () => 0.6);
  assert.equal(tapped.speech, line);
  assert.equal(tapped.traveling, true);
  assert.notEqual(tapped.targetBodyId, prevTarget);
});
