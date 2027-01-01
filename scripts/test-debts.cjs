const assert = require('node:assert/strict');
const { test } = require('node:test');

const { parseDebtForm, parseDebtPaymentForm } = require('../src/features/finance/utils/debts.ts');

test('a debt needs a name and an amount; rate and monthly payment are optional', () => {
  const form = { name: ' Auto ', amount: '1000.5', annualRate: '', monthlyPayment: '' };

  assert.deepEqual(parseDebtForm(form), { input: { name: 'Auto', amount: 1000.5, annualRate: null, monthlyPayment: null } });
  assert.deepEqual(parseDebtForm({ ...form, annualRate: '0', monthlyPayment: '200' }).input.annualRate, 0);
  assert.match(parseDebtForm({ ...form, name: '  ' }).problem, /nombre/);
  assert.match(parseDebtForm({ ...form, amount: '' }).problem, /monto/);
  assert.match(parseDebtForm({ ...form, amount: '-1' }).problem, /monto/);
  assert.match(parseDebtForm({ ...form, monthlyPayment: '0' }).problem, /mensual/);
});

test('a payment needs a date, an amount and no more interest than itself', () => {
  const form = { date: '2026-12-31', amount: '300', interestAmount: '' };

  assert.deepEqual(parseDebtPaymentForm(form), { input: { date: '2026-12-31', amount: 300, interestAmount: 0 } });
  assert.match(parseDebtPaymentForm({ ...form, date: '' }).problem, /fecha/);
  assert.match(parseDebtPaymentForm({ ...form, amount: '0' }).problem, /abono/);
  assert.match(parseDebtPaymentForm({ ...form, interestAmount: '301' }).problem, /inter[eé]s/);
});
