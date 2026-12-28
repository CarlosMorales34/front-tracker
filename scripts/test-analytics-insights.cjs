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

const utils = (name) => require(`../src/features/analytics/utils/${name}.ts`);
const day = (date, values = {}) => ({
  date, sleepHours: null, workHours: null, activityHours: null, workoutMinutes: null, weightKg: null, ...values,
});

// Only the fields these rules read.
const summary = (overrides = {}) => ({
  range: { from: '2026-12-22', to: '2026-12-28', days: 7 },
  work: { averageDayHours: 6 },
  activities: { averageDayHours: 2 },
  training: { activeDays: 4 },
  body: { currentWeightKg: 71.4, targetWeightKg: 68, goalType: 'lose' },
  comparison: {
    minSamples: 3, sleepChangeHours: -35 / 60, workChangeHours: 0.5, activityChangeHours: 0,
    trainingDaysChange: 1, weightChangeKg: -0.6,
  },
  timeline: [],
  ...overrides,
});

test('the period offers 7, 30 and 90 days ending today', () => {
  const { RANGE_OPTIONS, buildRange } = utils('range');
  const today = new Date(2026, 11, 28);
  assert.deepEqual(RANGE_OPTIONS.map((option) => [option.key, option.label]), [['7d', '7 días'], ['30d', '30 días'], ['90d', '90 días']]);
  assert.deepEqual(buildRange('7d', today), { from: '2026-12-22', to: '2026-12-28' });
  assert.deepEqual(buildRange('30d', today), { from: '2026-11-29', to: '2026-12-28' });
  assert.deepEqual(buildRange('90d', today), { from: '2026-09-30', to: '2026-12-28' });
});

test('changes are told in plain language, each with its tab and register screen', () => {
  const changes = utils('changes').buildChanges(summary());
  assert.deepEqual(changes.map((change) => [change.text, change.tab, change.register, change.comparable]), [
    ['Entrenaste 4 días, 1 más', 'training', '/salud/entrenamientos', true],
    ['Dormiste 35 min menos por noche', 'sleep', '/actividades', true],
    ['Trabajaste 30 min más por día registrado', 'work', '/actividades', true],
    ['Dedicaste lo mismo a tus actividades por día registrado', 'activities', '/actividades', true],
  ]);
});

test('with too few records a change says so instead of comparing', () => {
  const comparison = { minSamples: 7, sleepChangeHours: null, workChangeHours: null, activityChangeHours: null, trainingDaysChange: null };
  const changes = utils('changes').buildChanges(summary({ comparison }));
  assert.equal(changes.every((change) => !change.comparable), true);
  assert.deepEqual(changes.map((change) => change.text), [
    'Entreno: faltan registros en alguno de los dos periodos para comparar.',
    'Sueño: faltan registros para comparar (mínimo 7 fechas en cada periodo).',
    'Trabajo: faltan registros para comparar (mínimo 7 fechas en cada periodo).',
    'Actividades: faltan registros para comparar (mínimo 7 fechas en cada periodo).',
  ]);
});

test('an API without the comparison fields gets no list of changes', () => {
  assert.deepEqual(utils('changes').buildChanges(summary({ comparison: { sleepChangeHours: -0.5 } })), []);
});

test('each top figure has an arrow with its change', () => {
  const { figureChanges } = utils('changes');
  assert.deepEqual(figureChanges(summary()), {
    sleep: { arrow: '▼', text: '35 min menos por noche' },
    work: { arrow: '▲', text: '30 min más por día' },
    activities: { arrow: '=', text: 'igual que antes' },
    training: { arrow: '▲', text: '1 día más' },
    body: { arrow: '▼', text: '0.6 kg menos' },
  });
  // null: not comparable. undefined: the API does not say.
  const old = figureChanges(summary({ comparison: { sleepChangeHours: null } }));
  assert.equal(old.sleep, null);
  assert.equal(old.work, undefined);
  assert.equal(old.body, undefined);
});

test('the small charts group by Saturday week and leave a week without records empty', () => {
  const { figureSeries } = utils('weekly');
  // 2026-12-18 is a Friday: three weeks, the middle one without any record.
  const dates = Array.from({ length: 14 }, (_, index) => new Date(Date.UTC(2026, 11, 18 + index)).toISOString().slice(0, 10));
  const recorded = {
    '2026-12-18': { sleepHours: 6, workHours: 4, labeledHours: 1, workoutSessions: 2, weightKg: 72 },
    '2026-12-26': { sleepHours: 7, workHours: 3, labeledHours: 2, workoutSessions: 1, weightKg: 71 },
    '2026-12-27': { sleepHours: 8, workHours: 5, labeledHours: 1.5, workoutSessions: 1, weightKg: 70 },
  };
  const series = figureSeries(dates.map((date) => day(date, recorded[date] ?? {})));
  const values = (key) => series[key].points.map((point) => point.value);
  assert.deepEqual(values('sleep'), [6, null, 7.5]);
  assert.deepEqual(values('work'), [4, null, 8]);
  assert.deepEqual(values('activities'), [1, null, 3.5]);
  assert.deepEqual(values('training'), [1, null, 2]);
  assert.deepEqual(values('body'), [72, null, 70]);
  assert.deepEqual(series.work.points.map((point) => point.complete), [false, true, false]);
});

const goals = {
  week: { from: '2026-12-26', to: '2027-01-01' },
  activities: [
    { activityId: 'r', name: 'Lectura', weeklyHours: 5, restDays: [], days: [{ date: '2026-12-26', hours: 2 }, { date: '2026-12-27', hours: 3.5 }] },
    { activityId: 'i', name: 'Idiomas', weeklyHours: 3, restDays: [0], days: [] },
  ],
  // Saturday and Sunday are over on Monday the 28th, with only one workout.
  training: { targetDays: 5, restWeekdays: [3, 4], dates: ['2026-12-26'] },
};

test('goals show actual against target with the rules of the activity goals', () => {
  const rows = utils('goals').buildGoalRows(summary({ goals }));
  assert.deepEqual(rows.map((row) => [row.label, row.detail, row.percent]), [
    ['Lectura', '5.5 / 5 h esta semana · meta cumplida', 100],
    // A week without records is not shown as zero.
    ['Idiomas', 'Sin registro esta semana · meta 3 h', null],
    ['Entrenamiento', '1 / 5 días esta semana · faltan 4 · vas 1 atrás', 20],
    ['Peso', '71.4 kg · meta 68 kg · faltan 3.4 kg', null],
  ]);
});

test('what has no goal is hidden, and the weight goal can be met or lack a weigh-in', () => {
  const { buildGoalRows } = utils('goals');
  const none = { week: goals.week, activities: [], training: null };
  assert.deepEqual(buildGoalRows(summary({ goals: none, body: { currentWeightKg: 70, targetWeightKg: null } })), []);
  const weight = (body) => buildGoalRows(summary({ goals: none, body }))[0].detail;
  assert.equal(weight({ currentWeightKg: 68, targetWeightKg: 70, goalType: 'lose' }), '68 kg · meta 70 kg · meta cumplida');
  assert.equal(weight({ currentWeightKg: 68, targetWeightKg: 70, goalType: 'gain' }), '68 kg · meta 70 kg · faltan 2 kg');
  assert.equal(weight({ currentWeightKg: null, targetWeightKg: 70, goalType: 'gain' }), 'Sin registro de peso · meta 70 kg');
  // An API without goals shows none of them.
  assert.deepEqual(buildGoalRows(summary()), []);
});

test('the calendar tells a workout without duration from a date without workouts', () => {
  const { METRICS, dayLevel, describeDay, missingLabel } = utils('calendar');
  const training = METRICS.find((item) => item.key === 'training');
  const untimed = day('2026-12-26', { workoutSessions: 1 });
  const none = day('2026-12-27', { workoutSessions: null });
  const timed = day('2026-12-28', { workoutSessions: 1, workoutMinutes: 40 });
  const bounds = { min: 40, max: 40 };
  assert.deepEqual([untimed, none, timed].map((item) => dayLevel(training, item, bounds)), ['recorded', 0, 4]);
  assert.deepEqual([untimed, none, timed].map((item) => describeDay(training, item)), ['Sin duración registrada', 'Sin registro', '40 min']);
  assert.equal(missingLabel(training, [untimed, none]), 'Sin registro');
  // An API without the field keeps the previous wording.
  const old = day('2026-12-27');
  assert.equal(dayLevel(training, old, bounds), 0);
  assert.equal(describeDay(training, old), 'Sin duración registrada');
  assert.equal(missingLabel(training, [old]), 'Sin duración registrada');
});
