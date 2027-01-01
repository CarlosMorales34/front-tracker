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

const { periodTitle, periodRange, splitSettled, nextPayments, walletAfterPending, scheduleLabel, expenseChanges } = require('../src/features/finance/utils/payment-plan.ts');

const period = (kind, from, items = [], pending = 0) => ({ kind, from, to: from, items, pending });
const item = (status) => ({ status });

test('each period says which money pays it', () => {
  assert.equal(periodTitle(period('current', '2026-12-10')), 'Pagos actuales');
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

const rent = {
  id: 'rent', name: 'Rent', amount: 1500, dayOfMonth: 10, description: null,
  frequency: 'monthly', startDate: '2026-10-10', endDate: null, chargeMode: 'manual',
};
const asForm = (expense) => ({
  name: expense.name, amount: expense.amount, description: expense.description ?? '',
  frequency: expense.frequency, startDate: expense.startDate, dayOfMonth: expense.dayOfMonth,
  endDate: expense.endDate, chargeMode: expense.chargeMode,
});

test('saving an untouched payment changes nothing', () => {
  assert.deepEqual(expenseChanges(rent, asForm(rent)), {});
});

test('only the edited fields are sent', () => {
  const edited = { ...asForm(rent), name: ' Rent and water ', amount: 1650.5, description: ' Flat ', chargeMode: 'auto', endDate: '2027-06-10' };
  assert.deepEqual(expenseChanges(rent, edited), {
    name: 'Rent and water', amount: 1650.5, description: 'Flat', chargeMode: 'auto', endDate: '2027-06-10',
  });
});

// Moving the first date of a paid expense is refused; its day is not.
test('a monthly payment moves by its day, never by its first date', () => {
  assert.deepEqual(expenseChanges(rent, { ...asForm(rent), dayOfMonth: 20 }), { dayOfMonth: 20 });
});

test('changing how often it repeats always says from which date', () => {
  assert.deepEqual(expenseChanges(rent, { ...asForm(rent), frequency: 'biweekly' }), {
    frequency: 'biweekly', startDate: '2026-10-10',
  });
});

test('other frequencies move by their date, and a single payment has no end', () => {
  const insurance = { ...rent, frequency: 'yearly', dayOfMonth: null, endDate: '2029-01-01' };
  assert.deepEqual(expenseChanges(insurance, { ...asForm(insurance), startDate: '2027-02-01' }), { startDate: '2027-02-01' });
  assert.deepEqual(expenseChanges(insurance, { ...asForm(insurance), frequency: 'once' }), {
    frequency: 'once', startDate: '2026-10-10', endDate: null,
  });
});

test('a form that cannot be saved says why', () => {
  const { expenseFormProblem } = require('../src/features/finance/utils/payment-plan.ts');
  const form = { name: 'Renta', amount: 100, needsStartDate: true, startDate: '2027-01-10' };

  assert.equal(expenseFormProblem(form), null);
  assert.match(expenseFormProblem({ ...form, name: '  ' }), /concepto/);
  assert.match(expenseFormProblem({ ...form, amount: 0 }), /monto/);
  assert.match(expenseFormProblem({ ...form, startDate: '' }), /fecha/);
  assert.equal(expenseFormProblem({ ...form, needsStartDate: false, startDate: '' }), null);
});

test('a period says which days it covers', () => {
  assert.match(periodRange({ from: '2026-12-15', to: '2026-12-30' }), /^Del 15 .+ al 30 /);
});

test('what is still to be paid is apart from what is already settled', () => {
  const items = [item('paid'), item('pending'), item('skipped'), item('overdue')];
  const { open, settled } = splitSettled(items);
  assert.deepEqual(open.map((i) => i.status), ['pending', 'overdue']);
  assert.deepEqual(settled.map((i) => i.status), ['paid', 'skipped']);
});
