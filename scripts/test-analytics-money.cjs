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

const money = {
  currency: 'MXN',
  month: {
    month: '2026-12', income: 20000, expense: 8250.5, scheduledTotal: 5000, hasIncome: true, mixedCurrency: false,
    categories: [{ categoryId: 'food', name: 'Comida', total: 3000.5 }, { categoryId: null, name: 'Sin categoría', total: 250 }],
  },
  previous: {
    month: '2026-11', income: 0, expense: 9100, scheduledTotal: 5000, hasIncome: false, mixedCurrency: false,
    categories: [{ categoryId: 'food', name: 'Comida', total: 2800 }, { categoryId: 'fun', name: 'Ocio', total: 1300 }],
  },
};
const tabs = (props) => [...render('AnalyticsView', { range: '30d', onRangeChange: () => {}, ...props })
  .matchAll(/<button[^>]*role="tab"[^>]*>([^<]*)<\/button>/g)].map((tab) => tab[1]);
// The same number format as the Gastos screen.
const shown = (value) => `$${value.toLocaleString('es-MX')}`;

test('there is a Dinero tab only when the API reports money', () => {
  assert.equal(tabs({ summary: { ...summary, money } }).at(-1), 'Dinero');
  assert.equal(tabs({ summary: { ...summary, money: null } }).includes('Dinero'), false);
  assert.equal(tabs({ summary }).includes('Dinero'), false);
});

test('Dinero shows what came in against what went out, per month', () => {
  const html = textOf(render('MoneyTab', { summary: { ...summary, money } }));
  const [current, previous] = html.slice(html.indexOf('dic 2026'), html.indexOf('Gasto por categoría')).split('nov 2026');
  for (const figure of [shown(20000), shown(8250.5), `Entró ${shown(11749.5)} más de lo que salió`]) {
    assert.ok(current.includes(figure), `missing "${figure}" in: ${current}`);
  }
  assert.ok(previous.includes('Sin ingresos registrados') && previous.includes(shown(9100)), previous);
  assert.doesNotMatch(previous, /de lo que/);
});

test('Dinero shows each category against the previous month, with the scheduled expenses', () => {
  const html = textOf(render('MoneyTab', { summary: { ...summary, money } }));
  const categories = html.slice(html.indexOf('Gasto por categoría'));
  for (const line of [
    `Comida ${shown(3000.5)} Mes anterior: ${shown(2800)}`,
    `Sin categoría ${shown(250)} Mes anterior: sin gasto`,
    `Ocio Sin gasto Mes anterior: ${shown(1300)}`,
    `Gastos programados ${shown(5000)} Mes anterior: ${shown(5000)}`,
  ]) assert.ok(categories.includes(line), `missing "${line}" in: ${categories}`);
});

test('income in several currencies is not added up against the expenses', () => {
  const mixed = { ...money, month: { ...money.month, mixedCurrency: true } };
  const html = textOf(render('MoneyTab', { summary: { ...summary, money: mixed } }));
  assert.ok(html.includes('Hay ingresos en otra moneda'), html);
  assert.equal(html.includes(shown(20000)), false);
  assert.doesNotMatch(html, /de lo que/);
});
