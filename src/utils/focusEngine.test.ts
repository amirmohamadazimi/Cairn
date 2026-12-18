import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConsistencyGrid,
  buildDailySeries,
  buildTagBreakdown,
  calculateStreak,
  computeElapsedMinutes,
  computeRemainingSeconds,
  createSeedData,
  determineCelestialType,
  formatClock,
  formatDateKey,
  formatMinutes,
  getAstralRank,
  getCelestialCounts,
  getCelestialVariantsForDuration,
  normalizeCelestialType,
  normalizeTagList,
  resolvePreferredCelestialType,
  validateSessionDraft,
} from './focusEngine';
import type { FocusSession } from '../types/focus';

test('determineCelestialType maps focus durations to sky objects and abandoned to meteor', () => {
  assert.equal(determineCelestialType(15, 'completed'), 'star');
  assert.equal(determineCelestialType(25, 'completed'), 'sun');
  assert.equal(determineCelestialType(45, 'completed'), 'jupiter');
  assert.equal(determineCelestialType(60, 'completed'), 'nebula');
  assert.equal(determineCelestialType(90, 'completed'), 'wormhole');
  assert.equal(determineCelestialType(120, 'completed'), 'pulsar');
  assert.equal(determineCelestialType(180, 'completed'), 'galaxy');
  assert.equal(determineCelestialType(240, 'completed'), 'hypernova');
  assert.equal(determineCelestialType(60, 'abandoned'), 'meteor');
});

test('same-tier celestial variants and preferred resolution work deterministically', () => {
  const planetVariants = getCelestialVariantsForDuration(45);
  assert.ok(planetVariants.includes('jupiter'));
  assert.ok(planetVariants.includes('red_earth'));
  assert.ok(planetVariants.includes('venus'));
  assert.ok(planetVariants.includes('saturn'));

  const sunVariants = getCelestialVariantsForDuration(30);
  assert.ok(sunVariants.includes('sun'));
  assert.ok(sunVariants.includes('red_sun'));
  assert.ok(sunVariants.includes('white_dwarf'));

  assert.equal(resolvePreferredCelestialType(45, 'completed', 'red_earth'), 'red_earth');
  assert.equal(resolvePreferredCelestialType(45, 'completed', 'venus'), 'venus');
  // Invalid tier override falls back safely to the duration tier default
  assert.equal(resolvePreferredCelestialType(25, 'completed', 'hypernova'), 'sun');
  assert.equal(resolvePreferredCelestialType(120, 'abandoned', 'pulsar'), 'meteor');

  const seeded = createSeedData(new Date(2026, 11, 12, 12, 0, 0));
  const counts = getCelestialCounts(seeded.sessions);
  assert.ok(counts.red_earth >= 1);
  assert.ok(counts.red_sun >= 1);
  assert.ok(counts.pulsar >= 1);
  assert.ok(counts.galaxy >= 1);
});

test('normalizeCelestialType migrates legacy stone types cleanly', () => {
  assert.equal(normalizeCelestialType('quartz', 90, 'completed'), 'wormhole');
  assert.equal(normalizeCelestialType('serpentine', 45, 'completed'), 'jupiter');
  assert.equal(normalizeCelestialType('pebble', 10, 'abandoned'), 'meteor');
  assert.equal(normalizeCelestialType('wormhole', 90, 'completed'), 'wormhole');
});

test('getAstralRank computes progression cleanly across boundaries', () => {
  const t1 = getAstralRank(90);
  assert.equal(t1.name, 'Stargazer');
  assert.equal(t1.progressPercent, 50);

  const t2 = getAstralRank(180);
  assert.equal(t2.name, 'Navigator');
  assert.equal(t2.progressPercent, 0);

  const maxTier = getAstralRank(5000);
  assert.equal(maxTier.name, 'Cosmographer');
  assert.equal(maxTier.nextTierMinutes, null);
  assert.equal(maxTier.progressPercent, 100);
});

test('calculateStreak counts consecutive days ending today or yesterday and tracks longest', () => {
  const ref = new Date(2026, 11, 12, 12, 0, 0);
  const make = (
    id: string,
    dateKey: string,
    status: 'completed' | 'abandoned' = 'completed'
  ): FocusSession => ({
    id,
    taskTitle: 'Task',
    tags: ['Deep Work'],
    durationMinutes: 25,
    targetMinutes: 25,
    status,
    celestialType: determineCelestialType(25, status),
    dateKey,
    startedAtMs: ref.getTime(),
  });

  const sessions: FocusSession[] = [
    make('1', '2026-12-11'),
    make('2', '2026-12-10'),
    make('3', '2026-12-09'),
    make('4', '2026-12-04'),
    make('5', '2026-12-03'),
    make('6', '2026-12-02'),
    make('7', '2026-12-01'),
    make('8', '2026-12-12', 'abandoned'),
  ];

  const streak = calculateStreak(sessions, ref);
  assert.equal(streak.currentStreak, 3);
  assert.equal(streak.longestStreak, 4);
  assert.equal(streak.activeDaysTotal, 7);
});

test('buildDailySeries and buildTagBreakdown aggregate completed sessions accurately', () => {
  const ref = new Date(2026, 11, 12, 12, 0, 0);
  const { tags, sessions } = createSeedData(ref);
  const series = buildDailySeries(sessions, 7, ref);

  assert.equal(series.length, 7);
  const todayPoint = series[series.length - 1];
  assert.equal(todayPoint.dateKey, formatDateKey(ref));
  assert.equal(todayPoint.totalMinutes, 85); // 45 + 25 + 15
  assert.equal(todayPoint.completedCount, 3);

  const breakdown = buildTagBreakdown(sessions, tags);
  assert.ok(breakdown.length >= 4);
  const totalShare = breakdown.reduce((sum, item) => sum + item.sharePercent, 0);
  assert.ok(totalShare >= 98 && totalShare <= 102);
});

test('buildConsistencyGrid returns 28 daily cells with intensity 0..4', () => {
  const ref = new Date(2026, 11, 12, 12, 0, 0);
  const { sessions } = createSeedData(ref);
  const grid = buildConsistencyGrid(sessions, 90, ref);
  assert.equal(grid.length, 28);
  const todayCell = grid[27];
  assert.equal(todayCell.totalMinutes, 85);
  assert.equal(todayCell.intensity, 3);
});

test('validateSessionDraft enforces required title, at least one tag, and bounded duration', () => {
  const emptyTitle = validateSessionDraft({
    taskTitle: '   ',
    tags: ['Deep Work'],
    durationMinutes: 25,
    targetMinutes: 25,
    status: 'completed',
    dateKey: '2026-12-12',
    startedAtMs: Date.now(),
  });
  assert.equal(emptyTitle.valid, false);

  const noTags = validateSessionDraft({
    taskTitle: 'Write tests',
    tags: [],
    durationMinutes: 25,
    targetMinutes: 25,
    status: 'completed',
    dateKey: '2026-12-12',
    startedAtMs: Date.now(),
  });
  assert.equal(noTags.valid, false);

  const valid = validateSessionDraft({
    taskTitle: '  Ship   feature  ',
    tags: ['Deep Work', 'deep work', 'Design', 'A', 'B', 'C', 'D'],
    durationMinutes: 30,
    targetMinutes: 30,
    status: 'completed',
    dateKey: '2026-12-12',
    startedAtMs: Date.now(),
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.sanitized.taskTitle, 'Ship feature');
    assert.equal(valid.sanitized.tags.length, 5);
  }
});

test('format helpers format clocks, minutes, and deduplicated tags cleanly', () => {
  assert.equal(formatClock(1500), '25:00');
  assert.equal(formatClock(65), '01:05');
  assert.equal(formatMinutes(45), '45m');
  assert.equal(formatMinutes(120), '2h');
  assert.equal(formatMinutes(135), '2h 15m');
  assert.deepEqual(normalizeTagList([' Design ', 'design', 'Writing']), ['Design', 'Writing']);
});

test('wall-clock timer helpers remain accurate across long background jumps', () => {
  const start = 1_700_000_000_000;
  const endAtMs = start + 25 * 60 * 1000; // 25 minutes
  // Simulate tab waking up after 10 minutes + 500ms of background throttling
  const afterTenMin = start + 10 * 60 * 1000 + 500;
  assert.equal(computeRemainingSeconds(endAtMs, afterTenMin), 15 * 60);

  // Simulate waking up past completion time
  const afterThirtyMin = start + 30 * 60 * 1000;
  assert.equal(computeRemainingSeconds(endAtMs, afterThirtyMin), 0);

  assert.equal(computeElapsedMinutes(25, 0, true), 25);
  assert.equal(computeElapsedMinutes(25, 15 * 60, false), 10);
  assert.equal(computeElapsedMinutes(25, 25 * 60 - 10, false), 1);
});
