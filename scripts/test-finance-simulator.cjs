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

const { simulatePayoff, compareExtra, formatMonths } = require('../src/features/finance/utils/debt-simulator.ts');

const debt = (balance, annualRate, monthlyPayment) => ({ balance, annualRate, monthlyPayment });

test('with no interest the debt is just divided, and the last payment is the rest', () => {
  assert.deepEqual(simulatePayoff(debt(1000, 0, 300)), { status: 'paid', months: 4, totalInterest: 0, totalPaid: 1000 });
});

test('interest accrues monthly on what is left, to the cent', () => {
  // 120% a year = 10% a month: 100 -> 110-60 = 50 -> 55-55 = 0.
  assert.deepEqual(simulatePayoff(debt(100, 120, 60)), { status: 'paid', months: 2, totalInterest: 15, totalPaid: 115 });
});

test('a payment that does not cover the interest never pays the debt', () => {
  assert.deepEqual(simulatePayoff(debt(10000, 36, 300)), { status: 'never', firstInterest: 300 });
  assert.equal(simulatePayoff(debt(10000, 36, 100)).status, 'never');
});

test('a debt that takes more than 100 years is reported, not looped forever', () => {
  assert.equal(simulatePayoff(debt(100000, 0, 0.01)).status, 'too_long');
});

test('missing or invalid figures give no result', () => {
  for (const input of [debt(0, 10, 100), debt(100, -1, 100), debt(100, NaN, 100), debt(100, 10, 0)]) {
    assert.equal(simulatePayoff(input), null);
  }
});

test('an extra payment is compared in months and interest saved', () => {
  const result = compareExtra(debt(100, 120, 60), 50);
  assert.deepEqual(result.withExtra, { status: 'paid', months: 1, totalInterest: 10, totalPaid: 110 });
  assert.equal(result.savedMonths, 1);
  assert.equal(result.savedInterest, 5);
});

test('when only the extra makes it payable there is nothing to subtract', () => {
  const result = compareExtra(debt(10000, 36, 300), 500);
  assert.equal(result.base.status, 'never');
  assert.equal(result.withExtra.status, 'paid');
  assert.equal(result.savedMonths, null);
  assert.equal(result.savedInterest, null);
});

test('no extra, no comparison', () => {
  assert.equal(compareExtra(debt(100, 0, 50), 0).withExtra, null);
});

test('months read as months and years', () => {
  assert.equal(formatMonths(1), '1 mes');
  assert.equal(formatMonths(11), '11 meses');
  assert.equal(formatMonths(14), '14 meses (1 año y 2 meses)');
  assert.equal(formatMonths(24), '24 meses (2 años)');
});
