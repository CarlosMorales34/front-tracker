const assert = require('node:assert/strict');
const { test } = require('node:test');

const { getWeekNumberForYear, getWeekStartForWeekNumber, getCurrentWeekYear } = require('../src/shared/lib/week.ts');

const numberOf = (weekStart) => getWeekNumberForYear(weekStart, Number(weekStart.slice(0, 4)));

test('week 1 is the first week that starts inside the year', () => {
  assert.equal(numberOf('2026-12-19'), 51);
  assert.equal(numberOf('2026-12-26'), 52);
  assert.equal(numberOf('2027-01-02'), 1);
  assert.equal(getWeekStartForWeekNumber(2027, 1), '2027-01-02');
  assert.equal(getWeekStartForWeekNumber(2026, 52), '2026-12-26');
});

test('on new year day the current week still belongs to the year it started in', () => {
  assert.equal(getCurrentWeekYear(new Date(2027, 0, 1)), 2026);
  assert.equal(getCurrentWeekYear(new Date(2027, 0, 2)), 2027);
});
