const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

// Runs the real Modal.tsx against a minimal stand-in for React: enough to
// render it, fire its handlers and render again. No DOM.
let slots = [];
let cursor = 0;
let contextValue;
const react = {
  useState(initial) {
    const index = cursor++;
    if (!(index in slots)) slots[index] = initial;
    return [slots[index], (next) => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
  },
  useEffect() {},
  createContext: () => ({ Provider: 'provider' }),
  useContext: () => contextValue,
};
const element = (type, props) => ({ type, props });
const stubs = {
  react,
  'react/jsx-runtime': { jsx: element, jsxs: element },
  '../icons/icons': { CloseIcon: 'icon' },
  './ui.module.css': {},
};

function load() {
  const file = path.join(__dirname, '../src/shared/components/ui/Modal.tsx');
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  const exported = {};
  new Function('exports', 'require', outputText)(exported, (name) => stubs[name]);
  return exported;
}

const { Modal, ModalCancelButton } = load();

function find(node, match) {
  if (Array.isArray(node)) return node.map((child) => find(child, match)).find(Boolean);
  if (!node?.props) return undefined;
  return match(node) ? node : find(node.props.children, match);
}

// Opens a window; `answer` is what the user replies to the confirmation.
function open(t, props = {}, { answer = false } = {}) {
  slots = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const state = { closed: 0, asked: 0, answer };
  globalThis.window = { confirm: () => { state.asked++; return state.answer; } };
  t.after(() => { delete globalThis.window; });
  const render = () => {
    cursor = 0;
    return Modal({ title: 'Test', children: null, onClose: () => state.closed++, ...props });
  };
  const settle = () => t.mock.timers.tick(1_000);
  return {
    state,
    type() {
      find(render(), (node) => node.props.onChange)?.props.onChange();
    },
    tapOutside() {
      find(render(), (node) => 'data-visible' in node.props).props.onClick?.();
      settle();
    },
    pressX() {
      find(render(), (node) => node.props['aria-label'] === 'Cerrar').props.onClick();
      settle();
    },
    pressCancel() {
      contextValue = find(render(), (node) => node.type === 'provider').props.value;
      ModalCancelButton({ children: 'Cancelar' }).props.onClick();
      settle();
    },
  };
}

for (const action of ['tapOutside', 'pressX', 'pressCancel']) {
  test(`an untouched window closes on ${action} without asking`, (t) => {
    const modal = open(t);
    modal[action]();
    assert.deepEqual([modal.state.closed, modal.state.asked], [1, 0]);
  });
}

test('after typing, a tap outside does nothing', (t) => {
  const modal = open(t);
  modal.type();
  modal.tapOutside();
  assert.deepEqual([modal.state.closed, modal.state.asked], [0, 0]);
});

for (const action of ['pressX', 'pressCancel']) {
  test(`after typing, ${action} asks before closing`, (t) => {
    const modal = open(t);
    modal.type();
    modal[action]();
    assert.deepEqual([modal.state.closed, modal.state.asked], [0, 1]);
    modal.state.answer = true;
    modal[action]();
    assert.deepEqual([modal.state.closed, modal.state.asked], [1, 2]);
  });
}

test('a window that saves on close, or saves in place, can opt out after typing', (t) => {
  const modal = open(t, { hasUnsavedChanges: false });
  modal.type();
  modal.tapOutside();
  assert.deepEqual([modal.state.closed, modal.state.asked], [1, 0]);
});

test('a window can report unsaved changes that did not come from an input', (t) => {
  const modal = open(t, { hasUnsavedChanges: true });
  modal.tapOutside();
  modal.pressX();
  assert.deepEqual([modal.state.closed, modal.state.asked], [0, 1]);
});
