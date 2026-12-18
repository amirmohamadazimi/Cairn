import test from 'node:test';
import assert from 'node:assert/strict';
import type { GoogleTaskItem } from '../types/focus';
import {
  buildWeekDays,
  extractTaskDateKey,
  formatHoursTotal,
  formatTaskDuration,
  groupTasksByWeek,
  parseDurationMinutesFromText,
  parsePriorityFromText,
  toGoogleTaskDueIso,
} from './taskPlanner';

test('extractTaskDateKey and toGoogleTaskDueIso preserve calendar date without UTC shift', () => {
  assert.equal(extractTaskDateKey('2026-12-20T00:00:00.000Z'), '2026-12-20');
  assert.equal(extractTaskDateKey('2026-12-20T23:59:59.000Z'), '2026-12-20');
  assert.equal(extractTaskDateKey(undefined), null);
  assert.equal(toGoogleTaskDueIso('2026-12-20'), '2026-12-20T00:00:00.000Z');
  assert.equal(toGoogleTaskDueIso(null), null);
});

test('parseDurationMinutesFromText detects hours, decimals, combos, and minutes', () => {
  assert.equal(parseDurationMinutesFromText('Write design doc [2h]'), 120);
  assert.equal(parseDurationMinutesFromText('Deep work 1.5 hrs'), 90);
  assert.equal(parseDurationMinutesFromText('Fix bugs 1h 30m'), 90);
  assert.equal(parseDurationMinutesFromText('Quick email (45m)'), 45);
  assert.equal(parseDurationMinutesFromText('No estimate here'), null);
});

test('parsePriorityFromText detects priority markers in task text', () => {
  assert.equal(parsePriorityFromText('Ship release !high'), 'high');
  assert.equal(parsePriorityFromText('P1 Outage follow-up'), 'high');
  assert.equal(parsePriorityFromText('Clean desk !low'), 'low');
  assert.equal(parsePriorityFromText('Review PR p2'), 'medium');
  assert.equal(parsePriorityFromText('Regular task'), null);
});

test('groupTasksByWeek buckets tasks into Mon-Sun, sorts by priority, and computes daily hour totals', () => {
  // Friday, Dec 18, 2026 -> Mon Dec 14 to Sun Dec 20
  const refDate = new Date(2026, 11, 18);
  const weekDays = buildWeekDays(refDate, 0);
  assert.equal(weekDays.length, 7);
  assert.equal(weekDays[0].dateKey, '2026-12-14');
  assert.equal(weekDays[6].dateKey, '2026-12-20');

  const tasks: GoogleTaskItem[] = [
    {
      id: 't1',
      listId: 'L1',
      title: 'Low effort task',
      status: 'needsAction',
      due: '2026-12-18T00:00:00.000Z',
    },
    {
      id: 't2',
      listId: 'L1',
      title: 'Urgent launch check 2h',
      status: 'needsAction',
      due: '2026-12-18T00:00:00.000Z',
    },
    {
      id: 't3',
      listId: 'L1',
      title: 'Completed task 1h',
      status: 'completed',
      due: '2026-12-18T00:00:00.000Z',
    },
    {
      id: 't4',
      listId: 'L1',
      title: 'Old overdue task',
      status: 'needsAction',
      due: '2026-12-10T00:00:00.000Z',
    },
    {
      id: 't5',
      listId: 'L1',
      title: 'Backlog idea',
      status: 'needsAction',
    },
  ];

  const overrides = {
    'L1:t1': { priority: 'low' as const, estimatedMinutes: 30 },
    'L1:t2': { priority: 'high' as const },
  };

  const board = groupTasksByWeek(tasks, weekDays, overrides, '2026-12-18', true);
  const friday = board.days.find((d) => d.day.dateKey === '2026-12-18')!;

  assert.equal(friday.tasks.length, 3);
  assert.equal(friday.tasks[0].id, 't2'); // High priority first
  assert.equal(friday.tasks[1].id, 't1'); // Low priority second
  assert.equal(friday.tasks[2].id, 't3'); // Completed always last
  assert.equal(friday.activeMinutes, 150); // 120 + 30
  assert.equal(friday.totalMinutes, 210); // 120 + 30 + 60
  assert.equal(board.overdue.length, 1);
  assert.equal(board.overdue[0].id, 't4');
  assert.equal(board.unscheduled.length, 1);
  assert.equal(board.unscheduled[0].id, 't5');
  assert.equal(board.todayActiveMinutes, 150);
  assert.equal(formatHoursTotal(friday.activeMinutes), '2.5h');
  assert.equal(formatTaskDuration(90), '1h 30m');

  const hideDoneBoard = groupTasksByWeek(tasks, weekDays, overrides, '2026-12-18', false);
  const fridayNoDone = hideDoneBoard.days.find((d) => d.day.dateKey === '2026-12-18')!;
  assert.equal(fridayNoDone.tasks.length, 2);
});
