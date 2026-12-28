const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { test } = require('node:test');

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (!specifier.startsWith('.') || /\.[cm]?[jt]s$/.test(specifier)) throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});

const base = '../src/features/activities/utils';
const { getWeekDayChips, getWeekStartIso, shiftWeekIso } = require(`${base}/date-range.ts`);
const { computeGoalProgress, describeGoalProgress } = require(`${base}/goals.ts`);
const { attemptSave } = require(`${base}/save.ts`);
const { OfflineQueuedError } = require('../src/shared/lib/api-client.ts');

const isoDays = (dateIso) => getWeekDayChips(dateIso).map((day) => day.dateIso);

test('a week runs from Saturday to Friday', () => {
  assert.equal(getWeekStartIso('2026-12-19'), '2026-12-19'); // Saturday
  assert.equal(getWeekStartIso('2026-12-25'), '2026-12-19'); // Friday
  assert.equal(getWeekStartIso('2026-12-26'), '2026-12-26'); // next Saturday
});

test('a week can span two years', () => {
  assert.deepEqual(isoDays('2027-01-01'), [
    '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01',
  ]);
  assert.equal(shiftWeekIso('2027-01-02', -1, '2027-01-02'), '2026-12-26');
});

test('on Saturday the previous Friday is one week back', () => {
  const lastWeek = shiftWeekIso('2026-12-26', -1, '2026-12-26');
  assert.ok(isoDays(lastWeek).includes('2026-12-25'));
});

test('navigation never reaches a future week', () => {
  // Today is Friday: tomorrow already belongs to next week.
  assert.equal(shiftWeekIso('2026-12-25', 1, '2026-12-25'), '2026-12-25');
  assert.equal(shiftWeekIso('2026-12-18', 1, '2026-12-25'), '2026-12-25');
  assert.equal(shiftWeekIso('2026-12-18', -1, '2026-12-25'), '2026-12-11');
});

// Week 2026-12-19 (Sat) .. 2026-12-25 (Fri); rest on Saturday and Sunday.
const goal = { activityId: 'a', weeklyHours: 10, restDays: [0, 6] };
const week = (hours) => isoDays('2026-12-19').map((dateIso, index) => ({ dateIso, hours: hours[index] ?? null }));

test('rest days do not put the goal behind', () => {
  const progress = computeGoalProgress(goal, week([]), '2026-12-21'); // Monday, nothing before it but rest
  assert.equal(progress.status, 'on-track');
  assert.equal(progress.behindBy, 0);
});

test('partial progress counts active days elapsed and any hours logged', () => {
  const progress = computeGoalProgress(goal, week([1, null, 1, 1]), '2026-12-23'); // 2 of 5 active days gone
  assert.deepEqual(
    { done: progress.done, remaining: progress.remaining, behindBy: progress.behindBy, percent: progress.percent, status: progress.status },
    { done: 3, remaining: 7, behindBy: 1, percent: 30, status: 'behind' },
  );
  assert.equal(describeGoalProgress(progress, false), '3 / 10 h esta semana · faltan 7 h · vas 1 h atrás');
  assert.match(describeGoalProgress(progress, true), /Día de descanso$/);
});

test('a finished week is met or short, never "behind"', () => {
  assert.equal(computeGoalProgress(goal, week([null, null, 5, 5]), '2026-12-26').status, 'met');
  const short = computeGoalProgress(goal, week([null, null, 2]), '2026-12-26');
  assert.equal(short.status, 'missed');
  assert.equal(describeGoalProgress(short, false), '2 / 10 h esa semana');
});

test('an offline save counts as saved pending sync, other failures do not', async () => {
  assert.deepEqual(await attemptSave(async () => 1), { queued: false, value: 1 });
  assert.deepEqual(await attemptSave(async () => { throw new OfflineQueuedError(); }), { queued: true, value: undefined });
  await assert.rejects(attemptSave(async () => { throw new Error('nope'); }), /nope/);
});
