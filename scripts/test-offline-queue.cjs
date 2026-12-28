const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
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

const { apiFetch, OfflineQueuedError } = require('../src/shared/lib/api-client.ts');
const queue = require('../src/shared/lib/offline/mutation-queue.ts');

const QUEUE_KEY = 'vitalis:mutation-queue';

function token(userId, exp = 2_000_000_000) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'HS256' })}.${part({ id: userId, email: `${userId}@example.test`, exp })}.signature`;
}

const ALICE = token('alice');
const BOB = token('bob');

// Web Locks: one holder per name, the rest wait their turn.
function fakeLocks() {
  const tails = new Map();
  return {
    request(name, task) {
      const result = (tails.get(name) ?? Promise.resolve()).then(() => task());
      tails.set(name, result.catch(() => {}));
      return result;
    },
  };
}

// Installs a fake storage, network and navigator. `state.respond` decides what
// each queued request gets back; `state.refresh` does the same for /refresh.
// `webLocks: false` is a browser without Web Locks (plain http on a LAN).
function setup(t, { online = true, webLocks = true } = {}) {
  const locks = webLocks ? fakeLocks() : undefined;
  const values = new Map();
  const state = {
    values,
    online,
    failWrites: false,
    sent: [],
    refreshes: 0,
    respond: () => Response.json({ ok: true }),
    refresh: () => Response.json({ message: 'Refresh token faltante' }, { status: 401 }),
  };
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      if (state.failWrites) throw new DOMException('Quota exceeded', 'QuotaExceededError');
      values.set(key, value);
    },
    removeItem: (key) => values.delete(key),
  };
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  t.mock.getter(globalThis, 'navigator', () => ({ onLine: state.online, locks }));
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url === '/api/auth/refresh') {
      state.refreshes++;
      return state.refresh();
    }
    if (url === '/api/auth/logout') return new Response(null, { status: 204 });
    state.sent.push({ url, authorization: init.headers?.Authorization, body: init.body });
    return state.respond(url, init, state.sent.length);
  });
  queue.setQueueSession(null);
  t.after(() => {
    queue.setQueueSession(null);
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  });
  return state;
}

function add(url, accessToken = ALICE) {
  return queue.enqueueMutation(url, 'POST', '{}', {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`,
  });
}

const stored = (state) => JSON.parse(state.values.get(QUEUE_KEY) ?? '[]');
const urls = (entries) => entries.map((entry) => entry.url);

async function flushAs(accessToken) {
  queue.setQueueSession(accessToken);
  await queue.flushQueue();
}

test('a successful response removes changes, sent in order', async (t) => {
  const state = setup(t);
  add('/api/a');
  add('/api/b');
  await flushAs(ALICE);
  assert.deepEqual(urls(state.sent), ['/api/a', '/api/b']);
  assert.deepEqual(stored(state), []);
});

for (const [name, respond] of [
  ['500', () => Response.json({ message: 'boom' }, { status: 500 })],
  ['503', () => new Response('unavailable', { status: 503 })],
  ['429', () => Response.json({ message: 'slow down' }, { status: 429 })],
  ['no network', () => { throw new TypeError('Failed to fetch'); }],
]) {
  test(`${name} keeps every change in order and stops`, async (t) => {
    const state = setup(t);
    add('/api/a');
    add('/api/b');
    state.respond = respond;
    await flushAs(ALICE);
    assert.deepEqual(urls(state.sent), ['/api/a']);
    assert.deepEqual(urls(stored(state)), ['/api/a', '/api/b']);
    assert.equal(queue.getQueueLength(), 2);
    assert.deepEqual(queue.getFailedMutations(), []);
  });
}

test('401 renews the session and retries with the new token', async (t) => {
  const state = setup(t);
  const renewed = token('alice', 2_100_000_000);
  add('/api/a');
  state.respond = (_url, init) => init.headers.Authorization === `Bearer ${renewed}`
    ? Response.json({}, { status: 201 })
    : Response.json({ message: 'expired' }, { status: 401 });
  state.refresh = () => Response.json({ accessToken: renewed });
  await flushAs(ALICE);
  assert.equal(state.refreshes, 1);
  assert.deepEqual(state.sent.map((r) => r.authorization), [`Bearer ${ALICE}`, `Bearer ${renewed}`]);
  assert.deepEqual(stored(state), []);
});

test('401 keeps every change when the session cannot be renewed', async (t) => {
  const state = setup(t);
  add('/api/a');
  add('/api/b');
  state.respond = () => Response.json({ message: 'expired' }, { status: 401 });
  await flushAs(ALICE);
  assert.equal(state.refreshes, 1);
  assert.equal(state.sent.length, 1);
  assert.deepEqual(urls(stored(state)), ['/api/a', '/api/b']);
  assert.deepEqual(queue.getFailedMutations(), []);
});

test('a session renewed for another account never replays the change', async (t) => {
  const state = setup(t);
  add('/api/a');
  state.respond = () => Response.json({ message: 'expired' }, { status: 401 });
  state.refresh = () => Response.json({ accessToken: BOB });
  await flushAs(ALICE);
  assert.deepEqual(state.sent.map((r) => r.authorization), [`Bearer ${ALICE}`]);
  assert.deepEqual(urls(stored(state)), ['/api/a']);
});

for (const status of [400, 403, 404, 409, 422]) {
  test(`${status} moves the change to the failed list and continues`, async (t) => {
    const state = setup(t);
    add('/api/a');
    add('/api/b');
    state.respond = (url) => url === '/api/a'
      ? Response.json({ message: 'rejected' }, { status })
      : Response.json({});
    await flushAs(ALICE);
    assert.deepEqual(urls(state.sent), ['/api/a', '/api/b']);
    assert.equal(queue.getQueueLength(), 0);
    const [failed, ...others] = queue.getFailedMutations();
    assert.equal(others.length, 0);
    assert.equal(failed.url, '/api/a');
    assert.deepEqual(failed.failure, { status, message: 'rejected' });
    await queue.flushQueue();
    assert.equal(state.sent.length, 2, 'failed changes are not resent on their own');
  });
}

test('a failed change can be retried in its original position', async (t) => {
  const state = setup(t);
  add('/api/a');
  state.respond = () => Response.json({ message: 'rejected' }, { status: 400 });
  await flushAs(ALICE);
  add('/api/b');
  state.sent.length = 0;
  state.respond = () => Response.json({});
  assert.equal(queue.retryMutation(queue.getFailedMutations()[0].id), true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(urls(state.sent), ['/api/a', '/api/b']);
  assert.deepEqual(stored(state), []);
});

test('a failed change can be discarded', async (t) => {
  const state = setup(t);
  add('/api/a');
  state.respond = () => Response.json({ message: 'rejected' }, { status: 400 });
  await flushAs(ALICE);
  assert.equal(queue.discardMutation(queue.getFailedMutations()[0].id), true);
  assert.deepEqual(stored(state), []);
});

test('each change replays only for the account that made it', async (t) => {
  const state = setup(t);
  add('/api/alice', ALICE);
  add('/api/bob', BOB);
  await flushAs(BOB);
  assert.deepEqual(state.sent.map((r) => [r.url, r.authorization]), [['/api/bob', `Bearer ${BOB}`]]);
  assert.equal(queue.getQueueLength(), 0, 'another account\'s changes are not counted');
  assert.deepEqual(urls(stored(state)), ['/api/alice']);
  await flushAs(ALICE);
  assert.deepEqual(state.sent.at(-1).authorization, `Bearer ${ALICE}`);
  assert.deepEqual(stored(state), []);
});

test('nothing is sent after logging out', async (t) => {
  const state = setup(t);
  add('/api/a');
  queue.setQueueSession(ALICE);
  await apiFetch('/api/auth/logout', { method: 'POST' });
  await queue.flushQueue();
  assert.deepEqual(state.sent, []);
  assert.equal(stored(state).length, 1);
});

test('the access token is never persisted', async (t) => {
  const state = setup(t);
  add('/api/a');
  assert.equal(state.values.get(QUEUE_KEY).includes(ALICE), false);
  assert.equal(stored(state)[0].userId, 'alice');
});

const legacy = (url, headers) => ({ id: url, url, method: 'POST', body: '{}', headers, createdAt: 1 });

test('changes queued in the old format replay for their account, without keeping the token', async (t) => {
  const state = setup(t);
  state.values.set(QUEUE_KEY, JSON.stringify([legacy('/api/old', { Authorization: `Bearer ${ALICE}` })]));
  await flushAs(BOB);
  assert.deepEqual(state.sent, []);
  assert.equal(state.values.get(QUEUE_KEY).includes(ALICE), false);
  await flushAs(ALICE);
  assert.deepEqual(urls(state.sent), ['/api/old']);
  assert.deepEqual(stored(state), []);
});

test('old changes with no known account are shown, and sent only on request', async (t) => {
  const state = setup(t);
  state.values.set(QUEUE_KEY, JSON.stringify([legacy('/api/orphan', {})]));
  await flushAs(ALICE);
  assert.deepEqual(state.sent, []);
  assert.deepEqual(urls(queue.getFailedMutations()), ['/api/orphan']);
  queue.retryMutation('/api/orphan');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(state.sent.map((r) => r.authorization), [`Bearer ${ALICE}`]);
  assert.deepEqual(stored(state), []);
});

test('a change added while syncing is sent after the ones before it', async (t) => {
  const state = setup(t);
  add('/api/a');
  state.respond = (url) => {
    if (url === '/api/a') add('/api/b');
    return Response.json({});
  };
  await flushAs(ALICE);
  assert.deepEqual(urls(state.sent), ['/api/a', '/api/b']);
  assert.deepEqual(stored(state), []);
});

test('a change that cannot be removed after sending is not resent in a loop', async (t) => {
  const state = setup(t);
  add('/api/a');
  state.respond = () => {
    state.failWrites = true;
    return Response.json({});
  };
  await flushAs(ALICE);
  assert.equal(state.sent.length, 1);
});

for (const [name, online, options] of [
  ['a network error', true, undefined],
  ['being offline before sending', false, { queueOffline: 'before-send' }],
]) {
  test(`a failed local write after ${name} is not reported as saved`, async (t) => {
    const state = setup(t, { online });
    state.failWrites = true;
    state.respond = () => { throw new TypeError('Failed to fetch'); };
    await assert.rejects(apiFetch('/api/a', { method: 'POST' }, options), (error) =>
      !(error instanceof OfflineQueuedError) && /No se pudo guardar/.test(error.message));
  });
}

test('an unreadable queue is left untouched and nothing is reported as saved', async (t) => {
  const state = setup(t);
  state.values.set(QUEUE_KEY, '{not json');
  assert.equal(add('/api/a'), false);
  assert.equal(state.values.get(QUEUE_KEY), '{not json');
});

test('changes are still queued where crypto.randomUUID is unavailable', async (t) => {
  const state = setup(t);
  // Plain HTTP on a LAN address is not a secure context.
  t.mock.getter(globalThis, 'crypto', () => ({}));
  assert.equal(add('/api/a'), true);
  assert.equal(add('/api/b'), true);
  assert.notEqual(stored(state)[0].id, stored(state)[1].id);
});

// Each tab has its own memory and shares the storage with the others.
let tabs = 0;
async function openTab(accessToken = ALICE) {
  const file = pathToFileURL(path.join(__dirname, '../src/shared/lib/offline/mutation-queue.ts'));
  const tab = await import(`${file.href}?tab=${++tabs}`);
  tab.setQueueSession(accessToken);
  return tab;
}

const slow = () => new Promise((resolve) => setTimeout(() => resolve(Response.json({})), 20));

for (const [name, webLocks] of [['with Web Locks', true], ['without Web Locks', false]]) {
  test(`two open tabs send each change once, ${name}`, async (t) => {
    const state = setup(t, { webLocks });
    add('/api/a');
    add('/api/b');
    state.respond = slow;
    const [first, second] = [await openTab(), await openTab()];
    await Promise.all([first.flushQueue(), second.flushQueue()]);
    assert.deepEqual(urls(state.sent), ['/api/a', '/api/b']);
    assert.deepEqual(stored(state), []);
    add('/api/c');
    await second.flushQueue();
    assert.deepEqual(urls(state.sent), ['/api/a', '/api/b', '/api/c'], 'the turn is given back');
  });
}

test('without Web Locks, a request slower than the lease is still not resent by another tab', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 });
  const state = setup(t, { webLocks: false });
  add('/api/a');
  let answer;
  state.respond = () => new Promise((resolve) => { answer = () => resolve(Response.json({})); });
  const [first, second] = [await openTab(), await openTab()];
  const elapse = async (seconds) => {
    for (let i = 0; i < seconds * 4; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      t.mock.timers.tick(250);
    }
  };
  const flushes = [first.flushQueue()];
  await elapse(1);
  flushes.push(second.flushQueue());
  await elapse(300);
  assert.equal(state.sent.length, 1);
  answer();
  await elapse(1);
  await Promise.all(flushes);
  assert.equal(state.sent.length, 1);
  assert.deepEqual(stored(state), []);
});

test('without Web Locks, the turn of a closed tab expires', async (t) => {
  const state = setup(t, { webLocks: false });
  add('/api/a');
  state.values.set(`${QUEUE_KEY}:lock`, JSON.stringify({ owner: 'closed-tab', expiresAt: Date.now() - 1 }));
  await (await openTab()).flushQueue();
  assert.deepEqual(urls(state.sent), ['/api/a']);
});

test('a tab that waited for its turn refreshes what it shows', async (t) => {
  const state = setup(t);
  add('/api/a');
  state.respond = slow;
  const [first, second] = [await openTab(), await openTab()];
  let shown = second.getQueueLength();
  second.subscribeQueue(() => { shown = second.getQueueLength(); });
  await Promise.all([first.flushQueue(), second.flushQueue()]);
  assert.equal(shown, 0);
});

// The real BodyProgressView and API client on a minimal stand-in for React: its
// state is kept between renders and its effects run once. No DOM.
async function openBodyProgress(t, search = '') {
  const slots = [];
  const effects = [];
  let cursor = 0;
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], (next) => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
    },
    useCallback: (callback) => callback,
    useEffect: (effect) => effects.push(effect),
  };
  const element = (type, props) => ({ type, props });
  const lib = (name) => require(`../src/${name}`);
  const apiClient = lib('shared/lib/api-client.ts');
  // Transpiled, not required: the source imports types as values.
  const compile = (name, modules) => {
    const { outputText } = ts.transpileModule(readFileSync(path.join(__dirname, '../src', name), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    const exported = {};
    new Function('exports', 'require', outputText)(exported, (id) => modules[id]);
    return exported;
  };
  const stubs = {
    react,
    'react/jsx-runtime': { jsx: element, jsxs: element, Fragment: 'fragment' },
    '../../auth/context/AuthContext': { useAuth: () => ({ accessToken: ALICE }) },
    '../../../shared/components/icons/icons': {},
    '../../../shared/components/ui/ConfirmProvider': { useConfirm: () => async () => true },
    '../../../shared/components/ui/Spinner': { Spinner: 'spinner' },
    '../../../shared/components/ui/ui.module.css': {},
    '../../../shared/lib/week': lib('shared/lib/week.ts'),
    '../../../shared/lib/api-client': apiClient,
    '../services/body-progress.api': compile('features/body-progress/services/body-progress.api.ts', {
      '../../../shared/lib/api-client': apiClient,
    }),
    '../utils/period': lib('features/body-progress/utils/period.ts'),
    '../utils/units': lib('features/body-progress/utils/units.ts'),
    './GoalModal': { GoalModal: 'goal-modal' },
    './MeasurementModal': { MeasurementModal: 'measurement-modal' },
    './RecentMeasurements': { RecentMeasurements: 'recent-measurements' },
    './TrendChart': { TrendChart: 'trend-chart' },
    './body-progress.module.css': {},
  };
  const view = compile('features/body-progress/components/BodyProgressView.tsx', stubs);

  globalThis.window = { location: { search, pathname: '/salud/progreso' }, history: { replaceState() {} } };
  t.after(() => { delete globalThis.window; });
  const render = () => {
    cursor = 0;
    effects.length = 0;
    return view.BodyProgressView();
  };
  const find = (node, match) => {
    if (Array.isArray(node)) return node.map((child) => find(child, match)).find(Boolean);
    if (!node?.props) return undefined;
    return match(node) ? node : find(node.props.children, match);
  };
  render();
  for (const effect of [...effects]) effect();
  await new Promise((resolve) => setTimeout(resolve, 10));
  return {
    find: (type) => find(render(), (node) => node.type === type),
    click: (label) => find(render(), (node) => node.props.onClick && node.props.children === label).props.onClick(),
  };
}

function bodyServer(state) {
  state.respond = (url) => Response.json(url.endsWith('/summary')
    ? { goal: null, currentWeightKg: null, deltaVsPreviousPeriod: null, totalChangeSinceStart: 0, distanceToGoal: null, weeklyPaceKg: 0 }
    : []);
}

const goOffline = (state) => {
  state.respond = () => { throw new TypeError('Failed to fetch'); };
};

test('a weight saved offline closes the form and is queued once', async (t) => {
  const state = setup(t);
  bodyServer(state);
  const screen = await openBodyProgress(t, '?crear=peso');
  goOffline(state);
  await screen.find('measurement-modal').props.onSave({ measuredAt: '2026-12-28T08:00:00', weightKg: 72 });
  assert.equal(screen.find('measurement-modal'), undefined);
  assert.deepEqual(urls(stored(state)), ['/api/body-measurements']);
});

test('a weight goal saved offline closes the form and is queued once', async (t) => {
  const state = setup(t);
  bodyServer(state);
  const screen = await openBodyProgress(t);
  screen.click('Fijar meta');
  goOffline(state);
  await screen.find('goal-modal').props.onSave({ goalType: 'maintain', startWeightKg: 72 });
  assert.equal(screen.find('goal-modal'), undefined);
  assert.deepEqual(urls(stored(state)), ['/api/body-goals']);
});

test('deleting a measurement offline is queued without an error', async (t) => {
  const state = setup(t);
  bodyServer(state);
  const screen = await openBodyProgress(t);
  goOffline(state);
  await screen.find('recent-measurements').props.onDelete({ id: 'm1' });
  assert.deepEqual(urls(stored(state)), ['/api/body-measurements/m1']);
});

test('a weight the server rejects keeps the form open', async (t) => {
  const state = setup(t);
  bodyServer(state);
  const screen = await openBodyProgress(t, '?crear=peso');
  state.respond = () => Response.json({ message: 'Peso inválido' }, { status: 400 });
  await assert.rejects(screen.find('measurement-modal').props.onSave({ weightKg: -1 }), /Peso inválido/);
  assert.ok(screen.find('measurement-modal'));
  assert.deepEqual(stored(state), []);
});

test('the drained listener fires once, when the last pending change leaves the queue', async (t) => {
  setup(t);
  queue.setQueueSession(ALICE);
  let drained = 0;
  const stop = queue.subscribeQueueDrained(() => drained++);
  t.after(stop);
  const headers = { Authorization: `Bearer ${ALICE}` };
  queue.enqueueMutation('/api/a', 'PUT', '{}', headers);
  queue.enqueueMutation('/api/b', 'PUT', '{}', headers);
  assert.equal(drained, 0);
  await queue.flushQueue();
  assert.equal(queue.getQueueLength(), 0);
  assert.equal(drained, 1);
});
