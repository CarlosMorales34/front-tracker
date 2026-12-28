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

const prefill = require('../src/features/training/utils/exercise-prefill.ts');
const { formatRepsLabel } = require('../src/features/training/utils/workout-format.ts');
const { WEIGHT_STEP, stepValue, weightStep } = require('../src/features/training/utils/steppers.ts');

const template = { id: 0, name: 'Press de banca', weight: '135', isBodyweight: false, sets: '3', reps: ['10', '10', '10'] };
const last = {
  exerciseId: null, name: 'Press de banca', workoutDate: '2026-12-12',
  weight: 120, isBodyweight: false, sets: 3, reps: [10, 8, 6], setWeights: [100, 110, 120],
};
const weights = (row) => prefill.shownSetWeights(row);
const edit = (row, index, value, history) =>
  prefill.editWeight(row, prefill.applyLastPerformance(row, history), value, index);

test('the previous session restores the weight of each set', () => {
  assert.deepEqual(weights(prefill.applyLastPerformance(template, last)), ['100', '110', '120']);
});

test('a saved workout without per-set weights reads as the single weight on every set', () => {
  const [row] = prefill.rowsFromWorkout({ exercises: [{ ...last, setWeights: undefined }] });
  assert.deepEqual(weights(row), ['120', '120', '120']);
  assert.equal(row.weight, '120');
});

test('a weight typed on a set carries to the later sets that matched it', () => {
  // Typed keystroke by keystroke over identical sets.
  let row = edit(template, 0, '1');
  row = edit(row, 0, '14');
  assert.deepEqual(weights(row), ['14', '14', '14']);
  row = edit(row, 1, '20');
  assert.deepEqual(weights(row), ['14', '20', '20']);
  // Later sets that already differ are left alone.
  assert.deepEqual(weights(edit(template, 0, '105', last)), ['105', '110', '120']);
});

test('a set entered by hand is not overwritten by an earlier one', () => {
  let row = edit(template, 2, '135');
  row = edit(row, 0, '95');
  assert.deepEqual(weights(row), ['95', '95', '135']);
});

test('history that arrives late never replaces typed per-set weights', () => {
  const row = edit(template, 1, '150');
  assert.deepEqual(weights(prefill.applyLastPerformance(row, last)), ['135', '150', '150']);
});

test('adding a set repeats the last weight and removing one drops it', () => {
  const row = prefill.rowsFromWorkout({ exercises: [last] })[0];
  assert.deepEqual(weights(prefill.editSets(row, row, '4')), ['100', '110', '120', '120']);
  assert.deepEqual(weights(prefill.editSets(row, row, '2')), ['100', '110']);
});

test('switching to bodyweight or to another exercise drops the per-set weights', () => {
  const row = edit(template, 1, '150');
  assert.deepEqual(weights(prefill.editBodyweight(row, true)), ['', '', '']);
  const switched = prefill.changeExercise(prefill.applyLastPerformance(template, last), { name: 'Curl' }, []);
  assert.deepEqual(weights(switched), ['', '', '']);
});

test('editing one set of a saved workout counts as an unsaved change', () => {
  const workout = { durationSeconds: 60, comments: null, exercises: [{ ...last }] };
  const rows = prefill.rowsFromWorkout(workout);
  const state = { rows, comments: '', durationSeconds: 60 };
  assert.equal(prefill.hasUnsavedWorkoutChanges(workout, state), false);
  assert.equal(prefill.hasUnsavedWorkoutChanges(workout, { ...state, rows: [edit(rows[0], 2, '125')] }), true);
});

test('the payload carries per-set weights only when the sets differ', () => {
  const uniform = prefill.toExerciseInput(template);
  assert.deepEqual(uniform, { exerciseId: undefined, name: 'Press de banca', weight: 135, isBodyweight: false, sets: 3, reps: [10, 10, 10] });
  const mixed = prefill.toExerciseInput(edit(template, 2, ''));
  assert.equal(mixed.weight, 135);
  assert.deepEqual(mixed.setWeights, [135, 135, null]);
});

test('different set weights are all listed', () => {
  assert.equal(formatRepsLabel(120, [10, 8], false, [100, 120]), '100/120 lbs × 10/8 reps');
  assert.equal(formatRepsLabel(100, [10, 8], false, [100, 100]), '100 lbs × 10/8 reps');
  assert.equal(formatRepsLabel(20, [10, 8], true, [null, 20]), 'Corporal +0/20 lbs × 10/8 reps');
  assert.equal(prefill.formatPreviousPerformance(last), 'Anterior (12 dic): 100/110/120 lbs · 3 series · 10, 8, 6 reps');
});

test('steppers move weight 5 lb or 2.5 kg and never go below the minimum', () => {
  assert.equal(weightStep('lbs'), 5);
  assert.equal(weightStep('kg'), 2.5);
  assert.equal(WEIGHT_STEP, 5);
  assert.equal(stepValue('135', 5, 0), '140');
  assert.equal(stepValue('2.5', -5, 0), '0');
  assert.equal(stepValue('', 5, 0), '5');
  assert.equal(stepValue('', -5, 0), '');
  assert.equal(stepValue('1', -1, 1), '1');
  assert.equal(stepValue('', 1, 1), '1');
});
