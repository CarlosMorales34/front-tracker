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

const { restDue, toggleDone, removeRow } = require('../src/features/training/utils/supersets.ts');
const { rowsFromRoutine, toExerciseInput } = require('../src/features/training/utils/exercise-prefill.ts');

const row = (id, sets, extra = {}) => ({
  id, name: `e${id}`, weight: '10', isBodyweight: false, sets: String(sets), reps: Array(sets).fill('8'), ...extra,
});
// Checks set `set` of row `id` and says whether the rest should start.
const check = (rows, id, set) => {
  const next = rows.map((r) => (r.id === id ? toggleDone(r, set, true) : r));
  return [next, restDue(next, id, set)];
};

test('a single exercise rests after each checked set', () => {
  assert.equal(check([row(0, 3), row(1, 3)], 0, 0)[1], true);
});

test('a superset rests only after the set is checked in both exercises, in any order', () => {
  for (const [first, second] of [[0, 1], [1, 0]]) {
    const [rows, early] = check([row(0, 3, { linkedNext: true }), row(1, 3)], first, 0);
    assert.equal(early, false);
    assert.equal(check(rows, second, 0)[1], true);
  }
});

test('a set the other exercise does not have does not wait for it', () => {
  assert.equal(check([row(0, 4, { linkedNext: true }), row(1, 3)], 0, 3)[1], true);
});

test('three joined exercises wait for all three; the next one is apart', () => {
  let rows = [row(0, 1, { linkedNext: true }), row(1, 1, { linkedNext: true }), row(2, 1), row(3, 1)];
  let due;
  [rows] = check(rows, 0, 0);
  [rows, due] = check(rows, 1, 0);
  assert.equal(due, false);
  [rows, due] = check(rows, 2, 0);
  assert.equal(due, true);
});

test('unchecking never starts the rest', () => {
  const unchecked = toggleDone(toggleDone(row(0, 2), 0, true), 0, false);
  assert.equal(restDue([unchecked], 0, 0), false);
});

test('removing the end of a superset does not join the rest to the next exercise', () => {
  const rows = removeRow([row(0, 1, { linkedNext: true }), row(1, 1), row(2, 1)], 1);
  assert.deepEqual(rows.map((r) => [r.id, r.linkedNext ?? false]), [[0, false], [2, false]]);
});

test('a routine brings its supersets and the saved workout does not carry the checks', () => {
  const rows = rowsFromRoutine({ exercises: [
    { name: 'A', targetSets: 1, targetReps: 8, suggestedWeight: null, isBodyweight: true, supersetWithNext: true },
    { name: 'B', targetSets: 1, targetReps: 8, suggestedWeight: null, isBodyweight: true },
  ] });
  assert.deepEqual(rows.map((r) => r.linkedNext ?? false), [true, false]);
  const input = toExerciseInput(toggleDone(rows[0], 0, true));
  assert.equal('done' in input || 'linkedNext' in input, false);
});

const { holdScreenAwake } = require('../src/features/training/utils/wake-lock.ts');

function fakeScreen() {
  const log = [];
  const listeners = new Set();
  const nav = { wakeLock: { request: async () => { log.push('lock'); return { release: async () => { log.push('release'); } }; } } };
  const doc = {
    visibilityState: 'visible',
    addEventListener: (_, listener) => listeners.add(listener),
    removeEventListener: (_, listener) => listeners.delete(listener),
  };
  return { nav, doc, log, listeners, show: () => listeners.forEach((listener) => listener()) };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('the screen is kept on, asked again on return and released on close', async () => {
  const screen = fakeScreen();
  const close = holdScreenAwake(screen.nav, screen.doc);
  await settle();
  screen.show();
  await settle();
  close();
  await settle();

  assert.deepEqual(screen.log, ['lock', 'lock', 'release']);
  assert.equal(screen.listeners.size, 0);
});

test('a device without wake lock, or one that refuses it, is left as it was', async () => {
  holdScreenAwake({}, fakeScreen().doc)();
  const screen = fakeScreen();
  screen.nav.wakeLock.request = async () => { throw new Error('low battery'); };
  holdScreenAwake(screen.nav, screen.doc)();
  await settle();
});
