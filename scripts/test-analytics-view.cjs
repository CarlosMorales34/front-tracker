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

test('the screen opens in Resumen with six tabs and the period selector outside them', () => {
  const html = render('AnalyticsView', { summary, range: '30d', onRangeChange: () => {} });
  const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>([^<]*)<\/button>/g)];
  assert.deepEqual(tabs.map((tab) => tab[1]), ['Resumen', 'Sueño', 'Trabajo', 'Entreno', 'Cuerpo', 'Actividades']);
  assert.deepEqual(tabs.map((tab) => /aria-selected="true"/.test(tab[0])), [true, false, false, false, false, false]);
  assert.deepEqual(tabs.map((tab) => /tabindex="0"/.test(tab[0])), [true, false, false, false, false, false]);
  assert.equal([...html.matchAll(/role="tabpanel"/g)].length, 6);
  assert.ok(html.indexOf('aria-label="Periodo"') < html.indexOf('role="tablist"'));
  assertShows(html, ['30 días', '90 días', '2026-11-29', '2026-12-28']);
});

test('Resumen keeps the top figures, the observations and the records to review', () => {
  assertShows(render('SummaryTab', { summary }), [
    '7.25 h', '21/30 fechas registradas', '122.5 h', '18 días · 31 bloques', '144.3 h', 'Incluyen trabajo en su categoría',
    '11', '13 sesiones · 2.8/semana', '71.4 kg', 'Hace 2 días',
    '2 observaciones', 'Observación de sueño', 'Detalle de sueño', 'Peso registrado: 71.4 kg; meta 68 kg',
    'Aviso de registros', 'Detalle del aviso',
  ]);
});

test('Sueño keeps its figures and weekday averages, Saturday first', () => {
  const html = render('SleepTab', { summary });
  assertShows(html, [
    '7.25 h', '30 minutos menos que en el periodo anterior.', 'Comparación: 2026-10-30 · 2026-11-28; 19 fechas registradas.',
    '12 minutos más de variación', '23:10', '06:20', '37 min', '2 · 3.5 h', '8.4 h', '5 fechas', '6.8 h', '3 fechas',
  ]);
  assert.ok(textOf(html).indexOf('Sáb') < textOf(html).indexOf('Lun'));
});

test('Trabajo, Entreno, Cuerpo and Actividades keep their figures', () => {
  assertShows(render('WorkTab', { summary }), [
    '6.81 h', '12 de 18 días tienen varios bloques. 2 fechas de fin de semana con trabajo.', '08:15', '18:45',
    'Mañana', '08:10 · 12:40', '17 bloques',
  ]);
  assertShows(render('TrainingTab', { summary }), ['Desde 2026-12-21', 'Periodo parcial', '3 días']);
  assertShows(render('BodyTab', { summary }), ['71.4 kg', 'Hace 2 días', 'Cambio vs medicion anterior: -0.6 kg']);
  assertShows(render('ActivitiesTab', { summary }), [
    'Crecimiento', '14 h · 8 días activos', '73%', 'Lectura', '14 h · 8 días · 61% de la categoría', '1.75 h/día activo',
    '1 actividades sin registros en el periodo', 'Idiomas', 'Sin datos aún',
  ]);
});

test('explanatory notes are closed behind an info button', () => {
  for (const [name, note] of [
    ['SleepTab', 'Principal: el bloque más largo'],
    ['WorkTab', 'Medianas por grupo de inicio'],
    ['HeatmapCalendar', 'Sin registro no significa descanso'],
  ]) {
    const html = render(name, name === 'HeatmapCalendar' ? { days: summary.timeline } : { summary });
    const button = html.match(/<button[^>]*aria-expanded="false"[^>]*>/);
    assert.ok(button, `${name} has no closed info button`);
    assert.match(button[0], /aria-label="Información sobre [^"]+"/);
    const controlled = button[0].match(/aria-controls="([^"]+)"/)[1];
    const hidden = html.match(new RegExp(`<p[^>]*id="${controlled}"[^>]*>([^<]*)`));
    assert.ok(hidden && /hidden=""/.test(hidden[0]) && hidden[1].includes(note), `${name} note is not hidden`);
  }
});

test('the calendar shades recorded days, leaves missing ones empty and details the last day', () => {
  const html = render('HeatmapCalendar', { days: summary.timeline });
  const cells = [...html.matchAll(/<button[^>]*data-level="(\d)"[^>]*>/g)];
  assert.deepEqual(cells.map((cell) => cell[1]), ['1', '0', '4']);
  assert.match(cells[1][0], /aria-label="[^"]*sin registro"/i);
  assert.deepEqual(cells.map((cell) => /tabindex="0"/.test(cell[0])), [false, false, true]);
  assertShows(html, ['Sáb Dom Lun Mar Mié Jue Vie', 'Sueño: 8.00 h', 'Trabajo: 7.50 h', 'Actividades: 9.00 h', 'Entreno: 65 min']);
});

// The same screen with the fields a current API adds.
const current = {
  ...summary,
  activities: { ...summary.activities, recordedDays: 20, averageDayHours: 7.2 },
  timeline: [
    day('2026-12-26', { sleepHours: 6, workHours: 4, labeledHours: 5, workoutMinutes: null, workoutSessions: 1 }),
    day('2026-12-27', { workoutSessions: null, labeledHours: null }),
    day('2026-12-28', { sleepHours: 8, workHours: 7.5, labeledHours: 9, workoutMinutes: 65, workoutSessions: 1 }),
  ],
  comparison: {
    ...summary.comparison, minSamples: 7, workChangeHours: 0.5, activityChangeHours: null,
    trainingDaysChange: -2, weightChangeKg: -0.6,
  },
  goals: {
    week: { from: '2026-12-26', to: '2027-01-01' },
    activities: [{ activityId: 'r', name: 'Lectura', weeklyHours: 5, restDays: [], days: [{ date: '2026-12-27', hours: 2 }] }],
    training: null,
  },
};
const figures = (html) => [...html.matchAll(/<button[^>]*data-figure="(\w+)"[^>]*>([\s\S]*?)<\/button>/g)];

test('the period selector offers 7, 30 and 90 days', () => {
  const html = render('AnalyticsView', { summary, range: '7d', onRangeChange: () => {} });
  const options = [...html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>(\d+ días)<\/button>/g)];
  assert.deepEqual(options.map((option) => [option[2], option[1]]), [['7 días', 'true'], ['30 días', 'false'], ['90 días', 'false']]);
});

test('Resumen opens with the changes against the previous period', () => {
  const html = render('SummaryTab', { summary: current, onOpenTab: () => {} });
  assert.ok(textOf(html).trimStart().startsWith('Cambios frente a los 30 días anteriores'));
  assertShows(html, [
    'Entrenaste 11 días, 2 menos', 'Dormiste 30 min menos por noche', 'Trabajaste 30 min más por día registrado',
    'Actividades: faltan registros para comparar',
  ]);
  assert.ok(html.includes('href="/actividades"'), 'a change without records links to the register screen');
});

test('the top figures carry the change and a chart by week, and open their tab', () => {
  const html = render('SummaryTab', { summary: current, onOpenTab: () => {} });
  const buttons = figures(html);
  assert.deepEqual(buttons.map((button) => button[1]), ['sleep', 'work', 'activities', 'training', 'body']);
  assert.match(textOf(buttons[0][2]), /▼ *30 min menos por noche/);
  assert.match(textOf(buttons[2][2]), /Sin comparación/);
  for (const button of buttons.slice(0, 4)) assert.match(button[2], /<svg/, `${button[1]} has no chart`);
  assert.doesNotMatch(buttons[4][2], /<svg/, 'no weigh-in, no chart');
});

test('Resumen shows this week against the goals, and no panel without goals', () => {
  assertShows(render('SummaryTab', { summary: current, onOpenTab: () => {} }), ['Metas de esta semana', 'Lectura', '2 / 5 h esta semana']);
  assert.doesNotMatch(render('SummaryTab', { summary, onOpenTab: () => {} }), /Metas de esta semana/);
});

test('the calendar marks a workout without duration', () => {
  const html = render('HeatmapCalendar', { days: current.timeline, initialMetric: 'training' });
  const cells = [...html.matchAll(/<button[^>]*data-level="(\w+)"[^>]*>/g)];
  assert.deepEqual(cells.map((cell) => cell[1]), ['recorded', '0', '4']);
  assertShows(html, ['Sin registro', 'Sin duración registrada']);
});

test('Sueño names the recorded dates a comparison needs', () => {
  const comparison = { ...current.comparison, minSamples: 3, sleepChangeHours: null };
  assertShows(render('SleepTab', { summary: { ...current, comparison } }), ['al menos 3 fechas en ambos periodos']);
});
