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

const { nextOccurrence } = require('../src/features/finance/utils/recurrence.ts');
const { availableHeadline, formatMoney } = require('../src/features/finance/utils/outlook.ts');
const { RECURRENCE_LABELS } = require('../src/features/finance/types/finance.types.ts');

test('quincena is day 15 and the last day of the month, across months and years', () => {
  for (const [today, expected] of [
    ['2027-02-01', '2027-02-15'],
    ['2027-02-15', '2027-02-28'],
    ['2028-02-15', '2028-02-29'],
    ['2027-04-15', '2027-04-30'],
    ['2027-03-15', '2027-03-31'],
    ['2026-12-31', '2027-01-15'],
  ]) {
    assert.equal(nextOccurrence('2026-12-12', 'semimonthly', today), expected);
  }
});

test('the quincena already covered by the entry is not repeated', () => {
  assert.equal(nextOccurrence('2026-12-26', 'semimonthly', '2026-12-26'), '2027-01-15');
});

test('biweekly still means every 14 days and is labelled apart from quincena', () => {
  assert.equal(nextOccurrence('2026-12-12', 'biweekly', '2026-12-26'), '2027-01-09');
  assert.equal(RECURRENCE_LABELS.biweekly, 'Cada 14 días');
  assert.equal(RECURRENCE_LABELS.semimonthly, 'Quincenal (15 y último)');
});

test('a missing figure reads "No calculable", never $0', () => {
  assert.equal(availableHeadline(null, '$'), 'No calculable');
});

test('a real zero and a negative amount are shown as they are', () => {
  assert.equal(availableHeadline(0, '$'), '$0');
  assert.equal(formatMoney(-1250.5, 'US$'), '-US$1,250.5');
});
