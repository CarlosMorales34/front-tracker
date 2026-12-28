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

const {
  METRICS,
  buildCalendarWeeks,
  formatMetric,
  intensityLevel,
  metricBounds,
  saturdayFirst,
} = require('../src/features/analytics/utils/calendar.ts');
const { calendarIndexForKey, tabIndexForKey } = require('../src/features/analytics/utils/keyboard.ts');

const day = (date, values = {}) => ({
  date, sleepHours: null, workHours: null, activityHours: null, workoutMinutes: null, weightKg: null, ...values,
});
const metric = (key) => METRICS.find((item) => item.key === key);

test('calendar columns run Saturday to Friday, padded outside the range', () => {
  // 2026-12-23 is a Wednesday and 2026-12-28 a Monday.
  const days = ['23', '24', '25', '26', '27', '28'].map((n) => day(`2026-12-${n}`));
  assert.deepEqual(
    buildCalendarWeeks(days).map((week) => week.map((item) => item?.date.slice(8) ?? null)),
    [
      [null, null, null, null, '23', '24', '25'],
      ['26', '27', '28', null, null, null, null],
    ],
  );
});

test('a range that starts on Saturday and ends on Friday has no padding, and none has no weeks', () => {
  const days = ['26', '27', '28', '29', '30', '31'].map((n) => day(`2026-12-${n}`)).concat(day('2027-01-01'));
  const weeks = buildCalendarWeeks(days);
  assert.equal(weeks.length, 1);
  assert.equal(weeks[0].every(Boolean), true);
  assert.deepEqual(buildCalendarWeeks([]), []);
});

test('the selector offers sleep, work, activities and training, each reading its own value', () => {
  assert.deepEqual(METRICS.map((item) => item.key), ['sleep', 'work', 'activity', 'training']);
  const values = day('2026-12-28', { sleepHours: 7.5, workHours: 8, activityHours: 9.25, workoutMinutes: 45 });
  assert.deepEqual(METRICS.map((item) => item.value(values)), [7.5, 8, 9.25, 45]);
});

test('a value keeps the wording of the day detail; missing is never zero', () => {
  assert.equal(formatMetric(metric('sleep'), 7.5), '7.50 h');
  assert.equal(formatMetric(metric('work'), 0), '0.00 h');
  assert.equal(formatMetric(metric('sleep'), null), 'Sin registro');
  assert.equal(formatMetric(metric('training'), 45), '45 min');
  assert.equal(formatMetric(metric('training'), null), 'Sin duración registrada');
});

test('bounds only look at recorded values', () => {
  const days = [day('2026-12-26'), day('2026-12-27', { workHours: 7 }), day('2026-12-28', { workHours: 3 })];
  assert.deepEqual(metricBounds(days, metric('work')), { min: 3, max: 7 });
  assert.equal(metricBounds(days, metric('sleep')), null);
});

test('a missing record has no level, apart from the lowest recorded value', () => {
  const bounds = { min: 0, max: 8 };
  assert.equal(intensityLevel(null, bounds), 0);
  assert.equal(intensityLevel(null, null), 0);
  assert.equal(intensityLevel(0, bounds), 1);
});

test('more means a higher level, from the lowest to the highest recorded value', () => {
  const bounds = { min: 5, max: 9 };
  assert.deepEqual([5, 6, 7, 8, 9].map((value) => intensityLevel(value, bounds)), [1, 2, 3, 4, 4]);
  assert.equal(intensityLevel(6, { min: 6, max: 6 }), 4);
});

test('weekday averages are listed Saturday first', () => {
  const averages = [0, 1, 5, 6].map((weekday) => ({ weekday }));
  assert.deepEqual(saturdayFirst(averages).map((item) => item.weekday), [6, 0, 1, 5]);
  assert.deepEqual(averages.map((item) => item.weekday), [0, 1, 5, 6]);
});

test('arrows move one day or one week inside the calendar; Home and End jump to the ends', () => {
  assert.equal(calendarIndexForKey('ArrowLeft', 10, 30), 9);
  assert.equal(calendarIndexForKey('ArrowRight', 10, 30), 11);
  assert.equal(calendarIndexForKey('ArrowUp', 10, 30), 3);
  assert.equal(calendarIndexForKey('ArrowDown', 10, 30), 17);
  assert.equal(calendarIndexForKey('Home', 10, 30), 0);
  assert.equal(calendarIndexForKey('End', 10, 30), 29);
  assert.equal(calendarIndexForKey('ArrowUp', 3, 30), 3);
  assert.equal(calendarIndexForKey('ArrowDown', 25, 30), 25);
  assert.equal(calendarIndexForKey('ArrowRight', 29, 30), 29);
  assert.equal(calendarIndexForKey('Tab', 10, 30), null);
});

test('arrows move between tabs and wrap around', () => {
  assert.equal(tabIndexForKey('ArrowRight', 5, 6), 0);
  assert.equal(tabIndexForKey('ArrowLeft', 0, 6), 5);
  assert.equal(tabIndexForKey('ArrowRight', 1, 6), 2);
  assert.equal(tabIndexForKey('Home', 4, 6), 0);
  assert.equal(tabIndexForKey('End', 1, 6), 5);
  assert.equal(tabIndexForKey('Enter', 1, 6), null);
});
