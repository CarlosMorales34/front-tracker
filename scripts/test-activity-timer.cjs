const assert = require('node:assert/strict');
const { test } = require('node:test');

const { clockNow, elapsedMinutes, elapsedLabel, needsEndTime } = require('../src/features/activities/utils/timer.ts');

const timer = { activityId: 'a', date: '2026-12-27', time: '23:00' };

test('start and stop use the clock of the device', () => {
  assert.deepEqual(clockNow(new Date(2026, 11, 8, 7, 5, 59)), { date: '2026-12-08', time: '07:05' });
});

test('elapsed time crosses midnight and is never negative', () => {
  assert.equal(elapsedMinutes(timer, new Date(2026, 11, 28, 1, 15)), 135);
  assert.equal(elapsedMinutes(timer, new Date(2026, 11, 27, 22, 0)), 0);
  assert.equal(elapsedLabel(135), '2 h 15 min');
  assert.equal(elapsedLabel(5), '5 min');
});

test('after more than 16 hours the end time is asked', () => {
  assert.equal(needsEndTime(16 * 60), false);
  assert.equal(needsEndTime(16 * 60 + 1), true);
});
