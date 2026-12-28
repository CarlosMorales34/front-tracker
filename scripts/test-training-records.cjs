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

const { beatenRecords, describeNewRecords, describeRecords } = require('../src/features/training/utils/records.ts');
const { workoutApi } = require('../src/features/training/services/workout.api.ts');

const records = [
  {
    exerciseId: 'bench', name: 'Press de banca',
    maxWeight: { value: 135, date: '2026-12-12' },
    bestOneRepMax: { value: 180, weight: 135, reps: 10, date: '2026-12-12' },
    bestBodyweightReps: null,
  },
  {
    exerciseId: 'pull', name: 'Dominadas', maxWeight: null, bestOneRepMax: null,
    bestBodyweightReps: { value: 12, date: '2025-03-01' },
  },
];
const bench = { exerciseId: 'bench', name: 'Press de banca', weight: 135, isBodyweight: false, sets: 1, reps: [10] };
const pull = { exerciseId: 'pull', name: 'Dominadas', weight: null, isBodyweight: true, sets: 1, reps: [13] };

test('matching a record does not flag it, beating it does', () => {
  assert.deepEqual(beatenRecords(bench, records, []), []);
  assert.deepEqual(beatenRecords({ ...bench, weight: 140, reps: [1] }, records, []), ['peso máximo']);
  assert.deepEqual(beatenRecords({ ...bench, reps: [11] }, records, []), ['1RM estimado']);
  assert.deepEqual(beatenRecords({ ...bench, weight: 140, reps: [1, 10], setWeights: [100, 140] }, records, []), ['peso máximo', '1RM estimado']);
});

test('bodyweight reps are flagged only without extra weight', () => {
  assert.deepEqual(beatenRecords(pull, records, []), ['reps con peso corporal']);
  assert.deepEqual(beatenRecords({ ...pull, weight: 10 }, records, []), []);
});

test('a set without reps or an exercise without history flags nothing', () => {
  assert.deepEqual(beatenRecords({ ...bench, weight: 500, reps: [0] }, records, []), []);
  assert.deepEqual(beatenRecords({ ...bench, exerciseId: 'row', name: 'Remo', weight: 500 }, records, []), []);
});

test('announces the exercises whose record was beaten', () => {
  assert.equal(describeNewRecords([bench], records, []), null);
  assert.equal(describeNewRecords([bench, pull], records, []), '🏆 Nuevo récord: Dominadas (reps con peso corporal).');
});

test('lists each record with its date', () => {
  assert.deepEqual(describeRecords(records[0], 2026), ['Peso máximo: 135 lbs (12 dic)', '1RM estimado: 180 lbs (135 × 10, 12 dic)']);
  assert.deepEqual(describeRecords(records[1], 2026), ['Reps con peso corporal: 12 (1 mar 2025)']);
});

test('records are available offline from the cache', async (t) => {
  const cache = new Map();
  let online = true;
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, '/api/workouts/records');
    if (!online) throw new TypeError('Failed to fetch');
    return Response.json(records);
  });
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (key) => cache.get(key) ?? null, setItem: (key, value) => cache.set(key, value) },
    configurable: true,
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  });
  const context = { userId: 'alice' };
  await workoutApi.getRecords('token', context);
  online = false;
  assert.deepEqual(await workoutApi.getRecords('token', context), records);
});
