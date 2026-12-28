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
  barPercent,
  categoryNameError,
  formatMonthLabel,
  shiftMonth,
  sumMoney,
} = require('../src/features/expenses/utils/charts.ts');
const { expensesApi } = require('../src/features/expenses/services/expenses.api.ts');

test('money adds up in whole cents', () => {
  assert.equal(sumMoney([0.1, 0.2]), 0.3);
  assert.equal(sumMoney([19.99, 19.99, 19.99]), 59.97);
  assert.equal(sumMoney([]), 0);
});

test('a bar is proportional to the largest value and empty values draw nothing', () => {
  assert.equal(barPercent(50, 200), 25);
  assert.equal(barPercent(200, 200), 100);
  assert.equal(barPercent(0, 200), 0);
  assert.equal(barPercent(0, 0), 0);
});

test('month navigation crosses the year', () => {
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(formatMonthLabel('2026-09'), 'sep 2026');
});

test('a category name cannot be blank, repeated or the default one', () => {
  const categories = [{ id: 'c1', name: 'Comida' }];
  assert.equal(categoryNameError('Transporte', categories), null);
  assert.match(categoryNameError('   ', categories), /nombre/i);
  assert.match(categoryNameError(' comída ', categories), /Ya existe/);
  assert.match(categoryNameError('sin categoria', categories), /por defecto/);
  // Renaming a category to itself is allowed.
  assert.equal(categoryNameError('COMIDA', categories, 'c1'), null);
});

function captureBodies() {
  const bodies = [];
  global.fetch = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return new Response('{}', { status: 201 });
  };
  return bodies;
}

test('a new expense without category sends the same body as before', async () => {
  const bodies = captureBodies();
  await expensesApi.createDaily('Café', 50, '2026-12-28', 'token');
  await expensesApi.createDaily('Café', 50, '2026-12-28', 'token', null);
  assert.deepEqual(bodies, [
    { name: 'Café', amount: 50, expenseDate: '2026-12-28' },
    { name: 'Café', amount: 50, expenseDate: '2026-12-28' },
  ]);
});

test('a new expense sends its category', async () => {
  const bodies = captureBodies();
  await expensesApi.createDaily('Café', 50, '2026-12-28', 'token', 'c1');
  assert.equal(bodies[0].categoryId, 'c1');
});
