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
  applyLastPerformance,
  changeExercise,
  editBodyweight,
  editRep,
  editSets,
  editWeight,
  findLastPerformance,
  formatPreviousPerformance,
  hasUnsavedWorkoutChanges,
  restoredRow,
  routineTemplate,
  rowsFromRoutine,
  rowsFromWorkout,
  saveErrors,
} = require('../src/features/training/utils/exercise-prefill.ts');
const { pickerCatalog } = require('../src/features/training/utils/training-schedule.ts');
const { workoutApi } = require('../src/features/training/services/workout.api.ts');

const catalog = [
  { id: 'bench', name: 'Press de banca', aliases: ['press banca', 'bench'], recordCount: 2 },
  { id: 'squat', name: 'Sentadilla', aliases: [], recordCount: 1 },
  { id: 'row', name: 'Remo', aliases: [], recordCount: 0 },
];
const bench = {
  exerciseId: 'bench', name: 'Press de banca', workoutDate: '2026-12-12',
  weight: 135, isBodyweight: false, sets: 3, reps: [10, 10, 8],
};
const squat = {
  exerciseId: 'squat', name: 'Sentadilla', workoutDate: '2026-02-01',
  weight: 200, isBodyweight: false, sets: 2, reps: [5, 5],
};
const history = [bench, squat];
const routine = {
  id: 'push', name: 'Empuje', weekday: null,
  exercises: [
    { id: 'a', exerciseId: 'bench', name: 'Press de banca', targetSets: 4, targetReps: 12, suggestedWeight: 95, isBodyweight: false },
    { id: 'b', exerciseId: 'row', name: 'Remo', targetSets: 2, targetReps: 15, suggestedWeight: 60, isBodyweight: false },
  ],
};
const blankRow = { id: 0, name: '', weight: '', isBodyweight: false, sets: '1', reps: [''] };
const values = (row) => ({ weight: row.weight, sets: row.sets, reps: row.reps });
const shownFor = (row) => applyLastPerformance(row, findLastPerformance(history, row, catalog));

test('matches by catalog id first, then by name or a merged alias', () => {
  assert.equal(findLastPerformance(history, { exerciseId: 'bench', name: 'Old name' }, catalog), bench);
  assert.equal(findLastPerformance(history, { name: '  SENTADILLA ' }, []), squat);
  assert.equal(findLastPerformance(history, { name: 'Press Bánca' }, catalog), bench);
  assert.equal(findLastPerformance(history, { exerciseId: 'gone', name: 'Sentadilla' }, catalog), squat);
  assert.equal(findLastPerformance(history, { exerciseId: 'row', name: 'Remo' }, catalog), undefined);
  assert.equal(findLastPerformance(history, { name: '' }, catalog), undefined);
});

test('an id merged away resolves through the alias it left behind', () => {
  const stale = { ...rowsFromRoutine(routine)[0], exerciseId: 'merged-away', name: 'Press banca' };
  assert.equal(findLastPerformance(history, stale, catalog), bench);
  const renamed = changeExercise(stale, { id: 'bench', name: 'Press de banca' }, catalog);
  assert.equal(renamed.weight, '95');
});

test('the last session replaces the routine template', () => {
  const [row] = rowsFromRoutine(routine);
  assert.deepEqual(values(shownFor(row)), { weight: '135', sets: '3', reps: ['10', '10', '8'] });
});

test('an exercise without history keeps the routine template', () => {
  const row = rowsFromRoutine(routine)[1];
  assert.deepEqual(values(shownFor(row)), { weight: '60', sets: '2', reps: ['15', '15'] });
});

test('choosing an exercise by hand prefills it, even one done months ago', () => {
  const row = changeExercise(blankRow, { id: 'squat', name: 'Sentadilla' }, catalog);
  assert.deepEqual(values(shownFor(row)), { weight: '200', sets: '2', reps: ['5', '5'] });
});

test('history that arrives late never replaces what the user typed', () => {
  const [template] = rowsFromRoutine(routine);
  let row = editWeight(template, template, '150');
  row = editRep(row, template, 1, '6');
  assert.deepEqual(values(shownFor(row)), { weight: '150', sets: '3', reps: ['10', '6', '8'] });
});

test('a typed set count and typed reps beyond the last session survive', () => {
  const [template] = rowsFromRoutine(routine);
  assert.deepEqual(values(shownFor(editSets(template, template, '2'))), { weight: '135', sets: '2', reps: ['10', '10'] });
  assert.deepEqual(values(shownFor(editRep(template, template, 3, '4'))), { weight: '135', sets: '4', reps: ['10', '10', '8', '4'] });
});

test('clearing the sets field keeps the visible rows', () => {
  const [template] = rowsFromRoutine(routine);
  const row = editSets(template, shownFor(template), '');
  assert.deepEqual(values(shownFor(row)), { weight: '135', sets: '', reps: ['10', '10', '8'] });
});

test('a typed weight is not hidden by a bodyweight history', () => {
  const [template] = rowsFromRoutine(routine);
  const row = editWeight(template, template, '50');
  const shown = applyLastPerformance(row, { ...bench, isBodyweight: true, weight: null });
  assert.equal(shown.isBodyweight, false);
  assert.equal(shown.weight, '50');
  assert.equal(editBodyweight(template, true).weight, '');
});

test('typing a weight keeps the field that history made visible', () => {
  const template = { ...rowsFromRoutine(routine)[0], isBodyweight: true };
  const row = editWeight(template, shownFor(template), '140');
  assert.equal(shownFor(row).isBodyweight, false);
  assert.equal(shownFor(row).weight, '140');
});

test('switching exercise lets the new history fill fields left empty', () => {
  const [template] = rowsFromRoutine(routine);
  const toggled = editBodyweight(template, true);
  const switched = changeExercise(toggled, { id: 'squat', name: 'Sentadilla' }, catalog);
  assert.equal(shownFor(switched).isBodyweight, false);
  assert.equal(shownFor(switched).weight, '200');
});

test('reps recorded as zero are left blank', () => {
  const [template] = rowsFromRoutine(routine);
  assert.deepEqual(applyLastPerformance(template, { ...bench, reps: [10, 0, 8] }).reps, ['10', '', '8']);
});

test('switching exercise does not carry the previous one over', () => {
  const [template] = rowsFromRoutine(routine);
  const typed = editRep(template, shownFor(template), 0, '9');
  // No history and no template: the previous weight must not stick.
  const unknown = changeExercise(typed, { name: 'Curl' }, catalog);
  assert.equal(shownFor(unknown).weight, '');
  assert.equal(shownFor(unknown).reps[0], '9');
  // No history but part of the routine: use the routine template.
  const exercise = { id: 'row', name: 'Remo' };
  const inRoutine = changeExercise(template, exercise, catalog, routineTemplate([routine], exercise, catalog));
  assert.deepEqual(values(shownFor(inRoutine)), { weight: '60', sets: '2', reps: ['15', '15'] });
});

test('canonicalizing an alias is not a change of exercise', () => {
  const row = { ...blankRow, name: 'press banca', weight: '95', reps: ['12'] };
  const renamed = changeExercise(row, { id: 'bench', name: 'Press de banca' }, catalog);
  assert.deepEqual(renamed, { ...row, name: 'Press de banca', exerciseId: 'bench' });
});

test('saved workouts and restored drafts are never overwritten', () => {
  const [saved] = rowsFromWorkout({ exercises: [{ ...bench, weight: 100, sets: 1, reps: [3] }] });
  assert.deepEqual(values(applyLastPerformance(saved, squat)), { weight: '100', sets: '1', reps: ['3'] });
  const [template] = rowsFromRoutine(routine);
  const restored = restoredRow(template);
  assert.deepEqual(values(shownFor(restored)), values(template));
  assert.equal(restored.name, 'Press de banca');
  // An untouched empty row in a draft can still be prefilled once chosen.
  assert.equal(restoredRow(blankRow), blankRow);
});

test('describes the previous session with its date', () => {
  assert.equal(formatPreviousPerformance(bench), 'Anterior (12 dic): 135 lbs · 3 series · 10, 10, 8 reps');
  assert.equal(formatPreviousPerformance({ ...bench, isBodyweight: true, weight: 10, sets: 1, reps: [7] }),
    'Anterior (12 dic): Corporal +10 lbs · 1 serie · 7 reps');
  assert.equal(formatPreviousPerformance({ ...bench, weight: null }), 'Anterior (12 dic): sin peso · 3 series · 10, 10, 8 reps');
});

test('detects unsaved edits of an existing workout', () => {
  const workout = { durationSeconds: 600, comments: null, exercises: [{ ...bench }] };
  const state = { rows: rowsFromWorkout(workout), comments: '', durationSeconds: 600 };
  assert.equal(hasUnsavedWorkoutChanges(workout, state), false);
  assert.equal(hasUnsavedWorkoutChanges(workout, { ...state, comments: 'bien' }), true);
  assert.equal(hasUnsavedWorkoutChanges(workout, { ...state, durationSeconds: 0 }), true);
  assert.equal(hasUnsavedWorkoutChanges(workout, { ...state, rows: [editWeight(state.rows[0], state.rows[0], '1')] }), true);
  assert.equal(hasUnsavedWorkoutChanges(workout, { ...state, rows: [] }), true);
});

test('a zero duration and blank or zero reps block the save', () => {
  const [template] = rowsFromRoutine(routine);
  assert.deepEqual(saveErrors(60, [template]), []);
  const message = 'Faltan repeticiones (mínimo 1) en: Press de banca.';
  assert.deepEqual(saveErrors(0, [{ ...template, reps: ['10', ''] }]), [
    'La duración es 0: usa el cronómetro o el rango de horas.',
    message,
  ]);
  assert.deepEqual(saveErrors(60, [{ ...template, reps: ['10', '0'] }]), [message]);
});

test('a day without a routine offers the whole catalog', () => {
  assert.deepEqual(pickerCatalog(catalog, [], false), catalog);
  assert.deepEqual(pickerCatalog(catalog, [routine], false).map((exercise) => exercise.id), ['bench', 'row']);
  assert.deepEqual(pickerCatalog(catalog, [routine], true), catalog);
});

test('the last performance is available offline from the cache', async (t) => {
  const cache = new Map();
  let online = true;
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, '/api/workouts/last-performance');
    if (!online) throw new TypeError('Failed to fetch');
    return Response.json(history);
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
  await workoutApi.getLastPerformance('token', context);
  online = false;
  assert.deepEqual(await workoutApi.getLastPerformance('token', context), history);
});
