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

const { periodTitle, nextPayments, walletAfterPending, scheduleLabel } = require('../src/features/finance/utils/payment-plan.ts');

const period = (kind, from, items = [], pending = 0) => ({ kind, from, to: from, items, pending });
const item = (status) => ({ status });

test('each period says which money pays it', () => {
  assert.equal(periodTitle(period('current', '2026-12-10')), 'Antes del próximo cobro');
  assert.match(periodTitle(period('paycheck', '2026-12-15')), /^Cobro del 15 /);
  assert.match(periodTitle(period('month', '2027-01-01')), /^Enero/);
});

test('the home summary is about the next pay day, or the current period without one', () => {
  const current = period('current', '2026-12-10', [item('overdue')], 100);
  const next = period('paycheck', '2026-12-15', [item('pending'), item('paid')], 500);

  assert.deepEqual(nextPayments({ periods: [current, next] }), { title: periodTitle(next), count: 1, total: 500, overdue: 1 });
  assert.deepEqual(nextPayments({ periods: [current] }), { title: periodTitle(current), count: 1, total: 100, overdue: 1 });
  assert.equal(nextPayments({ periods: [] }), null);
});

test('what stays in the wallet is only known with a balance', () => {
  assert.equal(walletAfterPending(2000.1, 500.05), 1500.05);
  assert.equal(walletAfterPending(null, 500), null);
});

test('a schedule is described by frequency and who marks it', () => {
  assert.equal(scheduleLabel('biweekly', 'manual'), 'Cada 14 días · Lo marco yo');
  assert.equal(scheduleLabel(undefined, undefined), 'Cada mes · Automático');
});
