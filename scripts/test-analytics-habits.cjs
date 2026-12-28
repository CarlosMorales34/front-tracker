const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const components = path.join(__dirname, '../src/features/analytics/components');
const cache = new Map();

// Renders the real components to static HTML; only Next's Link and the CSS
// module are stand-ins.
function compile(source) {
  if (cache.has(source)) return cache.get(source);
  const { outputText } = ts.transpileModule(readFileSync(source, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  const real = createRequire(source);
  const exported = {};
  cache.set(source, exported);
  new Function('exports', 'require', outputText)(exported, (id) => {
    if (id.endsWith('.css')) return { __esModule: true, default: new Proxy({}, { get: (_, key) => key }) };
    if (id === 'next/link') {
      return { __esModule: true, default: ({ href, children }) => React.createElement('a', { href }, children) };
    }
    if (!id.startsWith('.')) return real(id);
    const base = path.resolve(path.dirname(source), id);
    return compile([`${base}.tsx`, `${base}.ts`].find((file) => existsSync(file)));
  });
  return exported;
}

const component = (name) => compile(path.join(components, `${name}.tsx`))[name];
const render = (name, props) => renderToStaticMarkup(React.createElement(component(name), props));
const textOf = (html) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const assertShows = (html, figures) => {
  const content = textOf(html);
  for (const figure of figures) assert.ok(content.includes(figure), `missing "${figure}" in: ${content}`);
};

const { registerHooks } = require('node:module');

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

const day = (date, values = {}) => ({
  date, sleepHours: null, workHours: null, activityHours: null, workoutMinutes: null, weightKg: null, ...values,
});
const activity = (name, totalHours) => ({
  activityId: name, name, totalHours, activeDays: totalHours ? 8 : 0, sharePercent: totalHours ? 61 : 0,
  avgHoursPerActiveDay: totalHours ? 1.75 : 0, hasEnoughData: totalHours > 0, dataMessage: totalHours ? null : 'Sin datos aún',
});

const summary = {
  range: { from: '2026-11-29', to: '2026-12-28', days: 30 },
  sleep: {
    hasData: true, days: 21, samples: 21, medianBedtime: '23:10', medianWakeTime: '06:20', averageHours: 7.25,
    medianHours: 7.1, bedtimeDispersionMinutes: 37, shortSleepDays: 4, secondaryHours: 3.5, secondarySamples: 2,
    weekdayAverages: [{ weekday: 1, averageHours: 6.8, samples: 3 }, { weekday: 6, averageHours: 8.4, samples: 5 }],
  },
  work: {
    hasData: true, days: 18, samples: 31, totalHours: 122.5, medianStartTime: '08:15', medianEndTime: '18:45',
    averageBlockHours: 3.9, mostFrequentStartBucket: '08:00', averageDayHours: 6.81, multiBlockDays: 12,
    weekendDays: 2, blocks: [{ period: 'morning', samples: 17, startTime: '08:10', endTime: '12:40' }], weekdayAverages: [],
  },
  activities: {
    hasData: true, totalHours: 144.3,
    categories: [{
      categoryId: 'c1', name: 'Crecimiento', color: '#123456', totalHours: 14, activeDays: 8, sharePercent: 73,
      avgHoursPerActiveDay: 1.75, hasEnoughData: true, dataMessage: null,
      activities: [activity('Lectura', 14), activity('Idiomas', 0)],
    }],
    topActivities: [],
  },
  training: {
    hasData: true, sessions: 13, totalHours: 12, averageMinutes: 55, sessionsPerWeek: 2.8, activeDays: 11,
    weeklyDays: [{ week: '2026-12-21', days: 3, complete: false }], lastWorkoutDate: '2026-12-27',
    weekdayCounts: [], topExercises: [],
  },
  body: {
    hasData: true, currentWeightKg: 71.4, previousWeightKg: 72, deltaVsPreviousKg: -0.6, goalType: 'lose',
    targetWeightKg: 68, distanceToTargetKg: -3.4, trendVsGoal: null, latestMeasurementAt: '2026-12-26',
    measurementCount: 2, measurementAgeDays: 2,
  },
  timeline: [
    day('2026-12-26', { sleepHours: 6, workHours: 4, activityHours: 5, workoutMinutes: 40 }),
    day('2026-12-27'),
    day('2026-12-28', { sleepHours: 8, workHours: 7.5, activityHours: 9, workoutMinutes: 65 }),
  ],
  dataQuality: { warnings: [{ id: 'w1', area: 'data-quality', severity: 'info', title: 'Aviso de registros', detail: 'Detalle del aviso' }] },
  comparison: {
    from: '2026-10-30', to: '2026-11-28', sleepDays: 19, sleepAverageHours: 6.9, sleepChangeHours: -0.5,
    bedtimeDispersionChangeMinutes: 12,
  },
  insights: [
    { id: 's', area: 'sleep', severity: 'info', title: 'Observación de sueño', detail: 'Detalle de sueño' },
    { id: 'b', area: 'body', severity: 'info', title: 'Peso registrado: 71.4 kg; meta 68 kg', detail: 'Cambio vs medicion anterior: -0.6 kg' },
  ],
};

const { compareHabits } = require('../src/features/analytics/utils/habits.ts');

let date = Date.UTC(2026, 10, 1);
const recorded = (count, values) => Array.from({ length: count }, () =>
  day(new Date((date += 86400000)).toISOString().slice(0, 10), { workoutSessions: null, labeledHours: null, ...values }));

// 8 training days and 7 others; sleep, work and activity hours differ between them.
const days = [
  ...recorded(8, { workoutSessions: 1, sleepHours: 8, workHours: 6, labeledHours: 4 }),
  ...recorded(7, { sleepHours: 6.5, workHours: 4, labeledHours: 2 }),
  // Nothing recorded to compare: counted nowhere.
  ...recorded(3, { workoutSessions: 1 }),
  ...recorded(3, {}),
];
const summarized = (comparisons) => comparisons.map((comparison) => [
  comparison.id, comparison.enough, comparison.groups.map((group) => [group.label, group.count, group.averageHours, group.missing]),
]);

test('compares sleep, work and activity hours between two groups of recorded dates', () => {
  assert.deepEqual(summarized(compareHabits(days)), [
    ['sleep-training', true, [['Días de entrenamiento', 8, 8, 0], ['Otros días', 7, 6.5, 0]]],
    ['work-sleep', true, [['Con 7 h de sueño o más', 8, 6, 0], ['Con menos de 7 h', 7, 4, 0]]],
    ['activities-training', true, [['Días de entrenamiento', 8, 4, 0], ['Otros días', 7, 2, 0]]],
  ]);
});

test('exactly 7 h of sleep is in the first group', () => {
  const [, work] = compareHabits(recorded(1, { sleepHours: 7, workHours: 5 }));
  assert.deepEqual(work.groups.map((group) => group.count), [1, 0]);
});

test('below 7 dates in a group it says how many are missing instead of averaging', () => {
  const [sleep] = compareHabits(days.slice(4));
  assert.equal(sleep.enough, false);
  assert.deepEqual(sleep.groups.map((group) => [group.count, group.averageHours, group.missing]), [[4, null, 3], [7, null, 0]]);
});

test('Resumen shows the comparisons with both counts and without claiming a cause', () => {
  const current = { ...summary, timeline: days };
  assertShows(render('SummaryTab', { summary: current, onOpenTab: () => {} }), [
    'Comparaciones entre hábitos', 'Sueño según si entrenaste', '8.00 h', '8 fechas', '6.50 h', '7 fechas',
    'no demuestran que una cosa cause la otra',
  ]);
  const short = textOf(render('SummaryTab', { summary: { ...summary, timeline: days.slice(4) }, onOpenTab: () => {} }));
  assert.ok(short.includes('Faltan 3 fechas en «Días de entrenamiento»'), short);
});

test('without the dates of an older API there are no comparisons', () => {
  assert.deepEqual(compareHabits(summary.timeline), []);
  assert.doesNotMatch(render('SummaryTab', { summary, onOpenTab: () => {} }), /Comparaciones entre hábitos/);
});
