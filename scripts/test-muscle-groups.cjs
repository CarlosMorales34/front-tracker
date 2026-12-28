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

const trainingComponents = path.join(__dirname, '../src/features/training/components');

// Runs a real component against a minimal stand-in for React: state in slots,
// effects re-run when their dependencies change. No DOM.
function mount(file, name, props, stubs = {}) {
  const slots = [];
  let cursor = 0;
  let effects = [];
  const slot = (make) => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = make();
    return index;
  };
  const react = {
    useState(initial) {
      const index = slot(() => (typeof initial === 'function' ? initial() : initial));
      return [slots[index], (next) => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
    },
    useRef(initial) {
      return slots[slot(() => ({ current: initial }))];
    },
    useMemo(make) {
      cursor++;
      return make();
    },
    useImperativeHandle(ref, make) {
      if (ref) ref.current = make();
    },
    useEffect(run, deps) {
      const index = slot(() => ({}));
      const stored = slots[index];
      const changed = !stored.deps || !deps || deps.some((dep, i) => dep !== stored.deps[i]);
      if (changed) effects.push(() => { stored.cleanup?.(); stored.deps = deps; stored.cleanup = run(); });
    },
  };
  // Function components without state (Stepper) are expanded in place.
  const element = (type, elementProps) => (typeof type === 'function' ? type(elementProps) : { type, props: elementProps });
  const compileModal = (source) => {
    const { outputText } = ts.transpileModule(readFileSync(source, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    const real = createRequire(source);
    const exported = {};
    new Function('exports', 'require', outputText)(exported, (id) => {
      if (id === 'react') return react;
      if (id === 'react/jsx-runtime') return { jsx: element, jsxs: element, Fragment: 'fragment' };
      if (id.endsWith('.css')) return {};
      if (id in stubs) return stubs[id];
      if (id === './Stepper') return compileModal(path.join(trainingComponents, 'Stepper.tsx'));
      // Other sibling and shared components are only rendered as elements.
      if (id.endsWith('/ui/Modal')) return { Modal: 'Modal', ModalCancelButton: 'ModalCancelButton' };
      if (id.endsWith('/icons/icons')) return new Proxy({}, { get: (_, key) => key });
      if (/^\.\/[A-Z]/.test(id)) return { [id.slice(2)]: id.slice(2) };
      return real(id);
    });
    return exported;
  };
  const exported = compileModal(path.join(trainingComponents, file));
  const render = () => {
    cursor = 0;
    const tree = exported[name](props);
    effects.splice(0).forEach((effect) => effect());
    return tree;
  };
  return { render, unmount: () => slots.forEach((value) => value?.cleanup?.()) };
}

function findAll(node, match) {
  if (Array.isArray(node)) return node.flatMap((child) => findAll(child, match));
  if (!node?.props) return [];
  return [...(match(node) ? [node] : []), ...findAll(node.props.children, match)];
}
const find = (tree, match) => findAll(tree, match)[0];
const text = (node) => {
  if (Array.isArray(node)) return node.map(text).join('');
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  return node?.props ? text(node.props.children) : '';
};
const button = (tree, label) => find(tree, (node) => node.type === 'button' && (node.props['aria-label'] === label || text(node) === label));

test('Entreno lists the sets of each muscle group per week, with a link to classify the rest', () => {
  const muscleSets = [{ week: '2026-12-19', complete: true, groups: [{ group: 'Pecho', sets: 12 }, { group: null, sets: 3 }] }];
  const html = render('TrainingTab', { summary: { ...summary, training: { ...summary.training, muscleSets } } });
  assertShows(html, ['Series por grupo muscular', 'Desde 2026-12-19', 'Pecho', '12 series', 'Sin clasificar', '3 series']);
  assert.match(html, /<a href="\/salud\/entrenamientos">Clasificar<\/a>/);
});

test('Entreno stays as before while exercises cannot be classified', () => {
  for (const training of [summary.training, { ...summary.training, muscleSets: null }]) {
    const html = render('TrainingTab', { summary: { ...summary, training } });
    assertShows(html, ['Entrenamiento por semana', 'Desde 2026-12-21', 'Periodo parcial', '3 días']);
    assert.doesNotMatch(html, /grupo muscular/);
  }
});

function openCatalog(exercise, offline = false) {
  const calls = [];
  const modal = mount('ExerciseCatalogModal.tsx', 'ExerciseCatalogModal', {
    catalog: [{ id: 'bench', name: 'Press de banca', aliases: [], recordCount: 2, ...exercise }],
    status: 'ready', offline, onClose() {}, onChanged() {},
  }, {
    '../../auth/context/AuthContext': { useAuth: () => ({ accessToken: 't' }) },
    '../../../shared/components/ui/ConfirmProvider': { useConfirm: () => async () => true },
    '../../../shared/components/ui/ui.module.css': {},
    '../services/exercise-catalog.api': { exerciseCatalogApi: { setMuscleGroup: async (...args) => { calls.push(args); } } },
    '../services/training-fetch': { trainingErrorMessage: (_, fallback) => fallback },
  });
  const select = (label) => find(modal.render(), (node) => node.type === 'select' && node.props['aria-label'] === label);
  select('Ejercicio').props.onChange({ target: { value: 'bench' } });
  return { select, calls };
}

test('the catalog saves the muscle group chosen for an exercise', async () => {
  const { select, calls } = openCatalog({ muscleGroup: null });
  assert.deepEqual(findAll(select('Grupo muscular').props.children, (node) => node.type === 'option').map(text),
    ['Sin clasificar', 'Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps', 'Piernas', 'Glúteos', 'Core', 'Otro']);
  select('Grupo muscular').props.onChange({ target: { value: 'Pecho' } });
  await new Promise(setImmediate);
  assert.deepEqual(calls, [['bench', 'Pecho', 't']]);
  assert.equal(select('Grupo muscular').props.value, 'Pecho');
});

test('the catalog has no muscle group while the server cannot store it', () => {
  assert.equal(openCatalog({}).select('Grupo muscular'), undefined);
});
