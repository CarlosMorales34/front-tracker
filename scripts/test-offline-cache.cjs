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

// A device that already holds responses cached without an account (old format).
const values = new Map([
  ['vitalis:cache:/api/expenses', JSON.stringify([{ id: 'someone-elses' }])],
  ['vitalis:cache:training:alice:/api/workouts', '[]'],
  ['theme', 'dark'],
]);
const storage = {
  get length() { return values.size; },
  key: (index) => [...values.keys()][index] ?? null,
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: (key) => values.delete(key),
};
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
globalThis.window = { addEventListener() {} };

const { apiFetch } = require('../src/shared/lib/api-client.ts');

function token(userId) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'HS256' })}.${part({ id: userId, exp: 2_000_000_000 })}.signature`;
}

const as = (userId) => ({ headers: { Authorization: `Bearer ${token(userId)}` } });

function network(t) {
  const state = { online: true, body: null };
  t.mock.method(globalThis, 'fetch', async () => {
    if (!state.online) throw new TypeError('Failed to fetch');
    return Response.json(state.body);
  });
  return state;
}

test('responses cached without an account are dropped from the device', () => {
  assert.equal(values.has('vitalis:cache:/api/expenses'), false);
  assert.equal(values.has('vitalis:cache:training:alice:/api/workouts'), true);
  assert.equal(values.get('theme'), 'dark');
});

test('offline, an account gets the data it saw itself', async (t) => {
  const net = network(t);
  net.body = [{ id: 'alice-expense' }];
  await apiFetch('/api/expenses?month=1', as('alice'));
  net.online = false;
  assert.deepEqual(await apiFetch('/api/expenses?month=1', as('alice')), [{ id: 'alice-expense' }]);
});

test('offline, an account never gets data cached by another account', async (t) => {
  const net = network(t);
  net.body = [{ id: 'alice-goal' }];
  await apiFetch('/api/body-goals/history', as('alice'));
  net.online = false;
  await assert.rejects(apiFetch('/api/body-goals/history', as('bob')), TypeError);
});

test('offline, a request with no session gets no cached data', async (t) => {
  const net = network(t);
  net.body = [{ id: 'alice-metric' }];
  await apiFetch('/api/metrics', as('alice'));
  net.online = false;
  await assert.rejects(apiFetch('/api/metrics'), TypeError);
});
