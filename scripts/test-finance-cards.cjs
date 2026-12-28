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

const { nextMonthlyDate, sumMoney } = require('../src/features/finance/utils/cards.ts');

test('next cut-off or due date: today counts, short months are clamped, years roll over', () => {
  assert.equal(nextMonthlyDate(25, '2026-12-25'), '2026-12-25');
  assert.equal(nextMonthlyDate(5, '2026-12-28'), '2027-01-05');
  assert.equal(nextMonthlyDate(31, '2026-02-10'), '2026-02-28');
  assert.equal(nextMonthlyDate(31, '2026-04-30'), '2026-04-30');
});

test('money is summed in cents', () => {
  assert.equal(sumMoney([0.1, 0.2]), 0.3);
  assert.equal(sumMoney([19500.1, 0.2, -500.3]), 19000);
  assert.equal(sumMoney([]), 0);
});
