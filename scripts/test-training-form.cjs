const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { registerHooks, createRequire } = require('node:module');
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

const components = path.join(__dirname, '../src/features/training/components');
const restTimer = require('../src/features/training/utils/rest-timer.ts');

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
  const compile = (source) => {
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
      if (id === './Stepper') return compile(path.join(components, 'Stepper.tsx'));
      // Other sibling and shared components are only rendered as elements.
      if (id.endsWith('/ui/Modal')) return { Modal: 'Modal', ModalCancelButton: 'ModalCancelButton' };
      if (id.endsWith('/icons/icons')) return new Proxy({}, { get: (_, key) => key });
      if (/^\.\/[A-Z]/.test(id)) return { [id.slice(2)]: id.slice(2) };
      return real(id);
    });
    return exported;
  };
  const exported = compile(path.join(components, file));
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

function storage(t) {
  const values = new Map();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
    configurable: true,
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  });
  return values;
}

// The component loads this same module instance through require.
require('../src/shared/lib/local-draft.ts').setDraftOwner('u1');
const DRAFT = 'vitalis:draft:u1:new-workout';
const storedDraft = JSON.stringify({ savedAt: 1, value: {
  timeMode: 'timer', elapsedSeconds: 30, rangeStart: '18:00', rangeEnd: '19:00', comments: 'x', appliedRoutineId: null,
  draftExercises: [{ id: 0, name: 'Remo', weight: '50', isBodyweight: false, sets: '1', reps: ['8'] }],
} });

function openWorkout(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const state = { closed: 0, saved: [] };
  const modal = mount('NewWorkoutModal.tsx', 'NewWorkoutModal', {
    catalog: [], onCatalogCreated() {}, defaultDate: '2026-12-21', lastPerformance: [],
    onClose: () => state.closed++, onSave: async (input) => { state.saved.push(input); },
  });
  t.after(modal.unmount);
  const close = () => find(modal.render(), (node) => node.type === 'Modal').props.onClose();
  return { ...modal, state, close };
}

test('discarding a new workout removes its draft', (t) => {
  const values = storage(t);
  const modal = openWorkout(t);
  modal.render();
  find(modal.render(), (node) => node.type === 'button' && text(node).includes('Agregar ejercicio')).props.onClick();
  modal.render();
  t.mock.timers.tick(600);
  assert.ok(values.has(DRAFT));
  modal.close();
  assert.equal(values.has(DRAFT), false);
  assert.equal(modal.state.closed, 1);
});

test('closing without answering about an older draft keeps it', (t) => {
  const values = storage(t);
  values.set(DRAFT, storedDraft);
  const modal = openWorkout(t);
  modal.render();
  modal.close();
  assert.equal(values.get(DRAFT), storedDraft);
});

test('a workout with no duration is not sent', async (t) => {
  storage(t);
  const modal = openWorkout(t);
  modal.render();
  find(modal.render(), (node) => node.type === 'ExercisePicker').props.onSelect({ name: 'Remo' });
  find(modal.render(), (node) => node.props['aria-label'] === 'Reps serie 1').props.onChange({ target: { value: '8' } });
  await button(modal.render(), 'Guardar entrenamiento').props.onClick();
  assert.equal(modal.state.saved.length, 0);
  assert.match(text(find(modal.render(), (node) => node.props.role === 'alert')), /La duración es 0/);
});

test('each set has its own weight and reps with + and - buttons', async (t) => {
  storage(t);
  const modal = openWorkout(t);
  modal.render();
  find(modal.render(), (node) => node.type === 'ExercisePicker').props.onSelect({ name: 'Remo' });
  find(modal.render(), (node) => node.props.placeholder === 'series').props.onChange({ target: { value: '2' } });
  const press = (label) => button(modal.render(), label).props.onClick();
  press('Subir peso serie 1');
  press('Subir peso serie 2');
  press('Subir reps serie 1');
  press('Subir reps serie 2');
  press('Subir reps serie 2');
  press('Bajar reps serie 2');
  press('Rango de horas');
  find(modal.render(), (node) => node.props.type === 'time').props.onChange({ target: { value: '17:00' } });
  await button(modal.render(), 'Guardar entrenamiento').props.onClick();
  const [saved] = modal.state.saved;
  assert.equal(saved.durationSeconds, 7200);
  assert.deepEqual(saved.exercises, [{ name: 'Remo', exerciseId: undefined, weight: 10, isBodyweight: false, sets: 2, reps: [1, 1], setWeights: [5, 10] }]);
});

function openTimer(t) {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const signals = [];
  const timer = mount('RestTimer.tsx', 'RestTimer', {}, {
    '../utils/rest-timer': { ...restTimer, signalRestDone: () => signals.push(1), createRestAudio: () => null },
  });
  t.after(timer.unmount);
  const shown = () => text(find(timer.render(), (node) => node.props.role === 'timer'));
  const press = (label) => button(timer.render(), label).props.onClick();
  return { ...timer, signals, shown, press };
}

test('the rest timer counts down, signals once and remembers the seconds', (t) => {
  const values = storage(t);
  const timer = openTimer(t);
  assert.equal(timer.shown(), '01:30');
  timer.press('Menos descanso');
  assert.equal(timer.shown(), '01:15');
  assert.equal(values.get('vitalis:rest-seconds'), '75');
  timer.press('Iniciar descanso');
  timer.render();
  t.mock.timers.tick(10_000);
  assert.equal(timer.shown(), '01:05');
  t.mock.timers.tick(65_000);
  timer.render();
  t.mock.timers.tick(5_000);
  assert.equal(timer.signals.length, 1);
  assert.equal(timer.shown(), '01:15');
});

test('stopping the rest timer cancels the signal', (t) => {
  storage(t);
  const timer = openTimer(t);
  timer.render();
  timer.press('Iniciar descanso');
  timer.render();
  timer.press('Detener descanso');
  timer.render();
  t.mock.timers.tick(200_000);
  assert.equal(timer.signals.length, 0);
});

test('rest seconds stay within limits and survive bad storage', (t) => {
  const values = storage(t);
  assert.equal(restTimer.loadRestSeconds(), 90);
  values.set('vitalis:rest-seconds', 'abc');
  assert.equal(restTimer.loadRestSeconds(), 90);
  assert.equal(restTimer.clampRestSeconds(1), 5);
  assert.equal(restTimer.clampRestSeconds(10_000), 600);
  assert.equal(restTimer.remainingSeconds(10_000, 500), 10);
  assert.equal(restTimer.remainingSeconds(10_000, 20_000), 0);
});

test('the end of the rest vibrates and beeps where supported', (t) => {
  const calls = [];
  const node = () => ({ connect: () => {}, start: () => calls.push('beep'), stop: () => {}, gain: {}, frequency: {} });
  const audio = { currentTime: 0, destination: {}, createOscillator: node, createGain: node };
  t.mock.getter(globalThis, 'navigator', () => ({ vibrate: () => calls.push('vibrate') }));
  restTimer.signalRestDone(audio);
  assert.deepEqual(calls, ['vibrate', 'beep', 'beep', 'beep']);
  assert.doesNotThrow(() => restTimer.signalRestDone(null));
});

test('in a superset the rest starts after the set is checked in both exercises', (t) => {
  storage(t);
  const routine = { id: 'r', name: 'Push', weekday: 1, weekdays: [1], exercises: [
    { id: 'a', name: 'Press', targetSets: 2, targetReps: 8, suggestedWeight: 20, isBodyweight: false, supersetWithNext: true },
    { id: 'b', name: 'Curl', targetSets: 2, targetReps: 10, suggestedWeight: 15, isBodyweight: false },
  ] };
  const { render } = mount('NewWorkoutModal.tsx', 'NewWorkoutModal', {
    catalog: [], routines: [routine], routinesReady: true, defaultDate: '2026-12-28', onClose() {}, onSave() {}, onCatalogCreated() {},
  });
  const checks = () => findAll(render(), (node) => node.props['aria-label'] === 'Serie 1 hecha');
  let started = 0;
  find(render(), (node) => node.type === 'RestTimer').props.ref.current = { start: () => { started += 1; } };

  checks()[0].props.onChange({ target: { checked: true } });
  assert.equal(started, 0);
  checks()[1].props.onChange({ target: { checked: true } });
  assert.equal(started, 1);
  assert.deepEqual(checks().map((node) => node.props.checked), [true, true]);
});
