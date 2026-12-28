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

// Runs the real modal against a minimal stand-in for React. No DOM.
function mount(props) {
  const source = path.join(__dirname, '../src/features/expenses/components/AddExpenseModal.tsx');
  const slots = [];
  let cursor = 0;
  const slot = (make) => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = make();
    return index;
  };
  const react = {
    useState(initial) {
      const index = slot(() => initial);
      return [slots[index], (next) => { slots[index] = next; }];
    },
    useRef: (initial) => slots[slot(() => ({ current: initial }))],
  };
  const element = (type, elementProps) => ({ type, props: elementProps });
  const { outputText } = ts.transpileModule(readFileSync(source, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  const real = createRequire(source);
  const exported = {};
  new Function('exports', 'require', outputText)(exported, (id) => {
    if (id === 'react') return react;
    if (id === 'react/jsx-runtime') return { jsx: element, jsxs: element, Fragment: 'fragment' };
    if (id.endsWith('.css')) return {};
    if (id.endsWith('/ui/Modal')) return { Modal: 'Modal', ModalCancelButton: 'ModalCancelButton' };
    return real(id);
  });
  return () => {
    cursor = 0;
    return exported.AddExpenseModal(props);
  };
}

function findAll(node, match) {
  if (Array.isArray(node)) return node.flatMap((child) => findAll(child, match));
  if (!node?.props) return [];
  return [...(match(node) ? [node] : []), ...findAll(node.props.children, match)];
}
const text = (node) => {
  if (Array.isArray(node)) return node.map(text).join('');
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  return node?.props ? text(node.props.children) : '';
};

function open(overrides = {}) {
  const created = [];
  const render = mount({
    title: 'Nuevo gasto',
    currencySymbol: '$',
    categories: [{ id: 'food', name: 'Comida' }, { id: 'ride', name: 'Transporte' }],
    concepts: [{ name: 'Café', amount: 45, categoryId: 'food' }, { name: 'Uber', amount: 90, categoryId: 'gone' }],
    onClose() {},
    onCreate: async (...args) => { created.push(args); },
    ...overrides,
  });
  const one = (match) => findAll(render(), match)[0];
  const fields = () => ({
    name: one((n) => n.props['data-tour'] === 'expense-name-input'),
    amount: one((n) => n.props['data-tour'] === 'expense-amount-input'),
    category: one((n) => n.type === 'select'),
  });
  const press = (label) => one((n) => n.type === 'button' && text(n) === label).props.onClick();
  const type = (field, value) => fields()[field].props.onChange({ target: { value } });
  const submit = () => one((n) => n.type === 'form').props.onSubmit({ preventDefault() {} });
  const values = () => Object.values(fields()).map((field) => field.props.value);
  return { render, created, press, type, submit, values };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('a recent concept fills name, amount and category', async () => {
  const modal = open();
  modal.press('Café · $45');
  assert.deepEqual(modal.values(), ['Café', '45', 'food']);
  modal.submit();
  await settle();
  assert.deepEqual(modal.created, [['Café', 45, 'food', false]]);
});

test('typing a known concept suggests its category and a chosen one wins', () => {
  const modal = open();
  modal.type('name', ' café');
  assert.equal(modal.values()[2], 'food');
  modal.type('category', 'ride');
  assert.equal(modal.values()[2], 'ride');
  modal.type('category', '');
  assert.equal(modal.values()[2], '');
});

test('a concept whose category no longer exists is left without one', () => {
  const modal = open();
  modal.press('Uber · $90');
  assert.deepEqual(modal.values(), ['Uber', '90', '']);
});

test('save and add another keeps the window ready for the next one', async () => {
  const modal = open();
  modal.press('Café · $45');
  modal.press('Guardar y agregar otro');
  await settle();
  assert.deepEqual(modal.created, [['Café', 45, 'food', true]]);
  assert.deepEqual(modal.values(), ['', '', '']);
});

test('a failed save keeps what was typed and says so', async () => {
  const modal = open({ onCreate: async () => { throw new Error('no'); } });
  modal.press('Café · $45');
  modal.press('Guardar y agregar otro');
  await settle();
  assert.deepEqual(modal.values(), ['Café', '45', 'food']);
  assert.match(text(modal.render()), /No se pudo guardar el gasto/);
});
