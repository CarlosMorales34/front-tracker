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

const { apiFetch, OfflineQueuedError } = require('../src/shared/lib/api-client.ts');
const { workoutApi } = require('../src/features/training/services/workout.api.ts');
const { workoutRoutineApi } = require('../src/features/training/services/workout-routine.api.ts');

function mockBrowser(t, fetch) {
  const values = new Map();
  t.mock.method(globalThis, 'fetch', fetch);
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  });
  return values;
}

test('cached training data is available offline only to the same account', async (t) => {
  let online = true;
  mockBrowser(t, async () => {
    if (!online) throw new TypeError('Failed to fetch');
    return Response.json([{ id: 'routine' }]);
  });
  const path = '/api/workout-routines';
  const alice = { offlineCacheKey: `training:alice:${path}` };
  await apiFetch(path, {}, alice);
  online = false;
  assert.deepEqual(await apiFetch(path, {}, alice), [{ id: 'routine' }]);
  await assert.rejects(apiFetch(path, {}, { offlineCacheKey: `training:bob:${path}` }), TypeError);
});

test('training reads stop waiting and use the last successful response', async (t) => {
  let stalled = false;
  mockBrowser(t, async (_url, { signal }) => {
    if (!stalled) return Response.json([{ id: 'exercise' }]);
    return new Promise((_, reject) => {
      const guard = setTimeout(() => reject(new Error('Request did not honor the deadline')), 250);
      signal?.addEventListener('abort', () => {
        clearTimeout(guard);
        reject(signal.reason);
      });
    });
  });
  const path = '/api/exercise-catalog';
  const options = { timeoutMs: 15, offlineCacheKey: `training:alice:${path}` };
  await apiFetch(path, {}, options);
  stalled = true;
  assert.deepEqual(await apiFetch(path, {}, options), [{ id: 'exercise' }]);
});

test('a caller-owned timeout is still a cancellation even when there is cached data', async (t) => {
  const controller = new AbortController();
  mockBrowser(t, async (_url, init) => {
    if (init.signal?.aborted) throw init.signal.reason;
    return Response.json([{ id: 'metric' }]);
  });
  const path = '/api/metrics';
  await apiFetch(path);
  const reason = new DOMException('Caller cancelled', 'TimeoutError');
  controller.abort(reason);
  await assert.rejects(apiFetch(path, { signal: controller.signal }), error => error === reason);
});

const workoutInput = { durationSeconds: 10, comments: null, exercises: [] };

test('workout saves still return server confirmation', async (t) => {
  mockBrowser(t, async (_url, init) => {
    assert.equal(init.method, 'POST');
    return Response.json({ id: 'workout' }, { status: 201 });
  });
  assert.deepEqual(await workoutApi.create(workoutInput), { id: 'workout' });
});

test('a stalled workout save ends without queuing an uncertain write', async (t) => {
  const realTimeout = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (callback, delay, ...args) =>
    realTimeout(callback, delay >= 8_000 ? 15 : delay, ...args));
  let requests = 0;
  const storage = mockBrowser(t, async (_url, { signal }) => {
    requests++;
    return new Promise((_, reject) => {
      const guard = realTimeout(() => reject(new Error('Save did not honor the deadline')), 150);
      signal?.addEventListener('abort', () => {
        clearTimeout(guard);
        reject(signal.reason);
      }, { once: true });
    });
  });
  await assert.rejects(workoutApi.create(workoutInput), { name: 'TimeoutError' });
  assert.equal(requests, 1);
  assert.equal(storage.size, 0);
});

test('only a workout known to be offline before sending is queued', async (t) => {
  let online = true;
  let requests = 0;
  t.mock.getter(globalThis, 'navigator', () => ({ onLine: online }));
  const storage = mockBrowser(t, async () => { requests++; throw new TypeError('Failed to fetch'); });
  await assert.rejects(workoutApi.create(workoutInput), TypeError);
  assert.equal(storage.size, 0);
  online = false;
  await assert.rejects(workoutApi.create(workoutInput), OfflineQueuedError);
  assert.equal(requests, 1);
  assert.equal(JSON.parse(storage.get('vitalis:mutation-queue')).length, 1);
});

test('catalog rename and merge fail visibly without queuing, unlike the existing workout save', async (t) => {
  const storage = mockBrowser(t, async () => { throw new TypeError('Failed to fetch'); });
  for (const [method, suffix] of [['PUT', ''], ['POST', '/merge']]) {
    await assert.rejects(
      apiFetch(`/api/exercise-catalog/source${suffix}`, { method }, { queueOffline: false }),
      (error) => error instanceof TypeError && !(error instanceof OfflineQueuedError),
    );
  }
  assert.equal(storage.size, 0);
  await assert.rejects(apiFetch('/api/workouts', { method: 'POST' }), OfflineQueuedError);
  assert.equal(storage.size, 1);
});

test('a canceled offline save does not persist or dispatch a mutation', async (t) => {
  t.mock.getter(globalThis, 'navigator', () => ({ onLine: false }));
  const storage = mockBrowser(t, async () => assert.fail('Canceled request reached fetch'));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(apiFetch('/api/workouts', { method: 'POST', signal: controller.signal },
    { timeoutMs: 8_000, queueOffline: 'before-send' }), { name: 'AbortError' });
  assert.equal(storage.size, 0);
});

test('routine writes retain the existing network-error queue behavior', async (t) => {
  t.mock.getter(globalThis, 'navigator', () => ({ onLine: true }));
  const storage = mockBrowser(t, async (_url, { signal }) => {
    assert.equal(signal, undefined);
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(workoutRoutineApi.create({ name: 'Routine', weekday: null, exercises: [] }), OfflineQueuedError);
  assert.equal(JSON.parse(storage.get('vitalis:mutation-queue'))[0].url, '/api/workout-routines');
});
