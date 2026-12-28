const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { registerHooks } = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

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

const { shiftWeekIso } = require('../src/features/activities/utils/date-range.ts');
const { activitiesApi } = require('../src/features/activities/services/activities.api.ts');
const { homeApi } = require('../src/features/dashboard/services/home.api.ts');

// Just enough React to render a component, fire a handler and render again.
let slots = [];
let cursor = 0;
const element = (type, props) => ({ type, props });
const react = {
  useState(initial) {
    const index = cursor++;
    if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
    return [slots[index], (next) => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
  },
  // Runs the effect on the first render and whenever its dependencies change.
  useEffect(effect, deps) {
    const index = cursor++;
    if (!slots[index] || deps.some((dep, i) => dep !== slots[index][i])) effect();
    slots[index] = deps;
  },
};

function loadComponent(name, stubs = {}) {
  const file = path.join(__dirname, `../src/features/activities/components/${name}.tsx`);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  const exported = {};
  new Function('exports', 'require', outputText)(exported, (specifier) => {
    if (stubs[specifier]) return stubs[specifier];
    if (specifier === 'react') return react;
    if (specifier === 'react/jsx-runtime') return { jsx: element, jsxs: element };
    if (specifier === '../utils/hours') return require('../src/features/activities/utils/hours.ts');
    // Icons, styles and child components only need to exist.
    return new Proxy({}, { get: (_, key) => String(key) });
  });
  return exported;
}

function findAll(node, match, found = []) {
  if (Array.isArray(node)) node.forEach((child) => findAll(child, match, found));
  else if (node?.props) {
    if (match(node)) found.push(node);
    findAll(node.props.children, match, found);
  }
  return found;
}

test('moving to the current week never lands on a future day', () => {
  // Today is Monday the 28th; Thursday of last week maps to this Thursday.
  assert.equal(shiftWeekIso('2026-12-24', 1, '2026-12-28'), '2026-12-28');
  // A day of this week that already happened keeps its weekday.
  assert.equal(shiftWeekIso('2026-12-19', 1, '2026-12-28'), '2026-12-26');
});

test('future days cannot be picked, past and current ones can', () => {
  const { DayChipStrip } = loadComponent('DayChipStrip');
  const days = ['2026-12-27', '2026-12-28', '2026-12-29'].map((dateIso) => ({ dateIso, weekdayLabel: 'DÍA', dayNumber: 1 }));
  const strip = DayChipStrip({ days, selectedDateIso: '2026-12-28', maxDateIso: '2026-12-28', onSelect: () => {} });

  assert.deepEqual(findAll(strip, (node) => node.type === 'button').map((button) => button.props.disabled), [false, false, true]);
});

test('a single-time routine with two old entries can drop one of them', () => {
  const { RoutineSection } = loadComponent('RoutineSection');
  const routine = { id: 'r', name: 'Cena', icon: 'moon', type: 'single', linkedActivityId: null, times: [{ start: '20:00' }, { start: '21:00' }] };
  const saved = [];
  slots = [];
  const section = RoutineSection({
    routines: [routine], categories: [], activities: [], selectedDateIso: '2026-12-01',
    onSaveTimes: async (_id, times) => saved.push(times), suggestionsByRoutineId: new Map(),
  });
  const [row] = findAll(section, (node) => typeof node.type === 'function');
  const render = () => { cursor = 0; return row.type(row.props); };
  const byLabel = (label) => findAll(render(), (node) => node.props['aria-label'] === label);

  byLabel('Editar horario de Cena')[0].props.onClick();
  byLabel('Quitar turno')[1].props.onClick();

  assert.deepEqual(saved, [[{ start: '20:00', end: null }]]);
});

test("the day's productivity is read again once its hours are saved", () => {
  const requested = [];
  const { DailyProductivityCard } = loadComponent('DailyProductivityCard', {
    '../../auth/context/AuthContext': { useAuth: () => ({ accessToken: 'token' }) },
    '../services/activities.api': {
      activitiesApi: { getDailyProductivity: async (dateIso) => (requested.push(dateIso), new Promise(() => {})) },
    },
  });
  slots = [];
  const render = (version) => { cursor = 0; DailyProductivityCard({ dateIso: '2026-12-26', version }); };

  render(0);
  render(0);
  render(1);

  assert.deepEqual(requested, ['2026-12-26', '2026-12-26']);
});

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

// 23:30 local on the 28th: already the 29th in UTC for any timezone behind it.
const lateNight = (t) => t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 28, 23, 30).getTime() });

test("saving times and reading the streak send the device's local date", async (t) => {
  lateNight(t);
  const sent = [];
  mockBrowser(t, async (url, init) => {
    sent.push([url, init.headers['X-Local-Date']]);
    return Response.json(url === '/api/home/summary'
      ? { streak: {}, productivity: {}, categoryHours: [], monthlyBalance: {}, currentWeight: {}, annualBalance: {} }
      : { hours: null, times: [] });
  });

  await activitiesApi.putActivityLog('a', '2026-12-01', [], 'token');
  await activitiesApi.putRoutineLog('r', '2026-12-01', [], 'token');
  await homeApi.getSummary('token');

  assert.deepEqual(sent, [
    ['/api/activities/a/log', '2026-12-28'],
    ['/api/fixed-routines/r/log', '2026-12-28'],
    ['/api/home/summary', '2026-12-28'],
  ]);
});

test('a time added offline is queued with the date of the day it was typed', async (t) => {
  lateNight(t);
  const values = mockBrowser(t, async () => { throw new TypeError('Failed to fetch'); });

  await assert.rejects(activitiesApi.putRoutineLog('r', '2026-12-28', [{ start: '22:00', end: null }], 'token'), {
    name: 'OfflineQueuedError',
  });

  const [queued] = JSON.parse(values.get('vitalis:mutation-queue'));
  assert.equal(queued.headers['X-Local-Date'], '2026-12-28');
});
