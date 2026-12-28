const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const publicFile = (url) => path.join(root, 'public', url);

function compile(file, globals = {}) {
  const { outputText } = ts.transpileModule(readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: () => ({}), ...globals });
  return exports;
}

function pngSize(url) {
  const bytes = readFileSync(publicFile(url));
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

test('the manifest makes the app installable', () => {
  const manifest = compile('src/app/manifest.ts').default();
  assert.equal(manifest.name, 'vitalis');
  assert.equal(manifest.start_url, '/dashboard');
  assert.equal(manifest.display, 'standalone');
  const sizes = manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose ?? 'any'}`);
  for (const needed of ['192x192 any', '512x512 any', '512x512 maskable']) assert.ok(sizes.includes(needed), needed);
  for (const icon of manifest.icons) assert.equal(pngSize(icon.src), icon.sizes, icon.src);
  assert.equal(pngSize('/icons/apple-touch-icon.png'), '180x180');
});

// Runs the real service worker against fake events, caches and network.
function worker() {
  const origin = 'https://vitalis.test';
  const listeners = {};
  const stores = new Map();
  const network = { online: true, requests: [] };
  const key = (request) => new URL(request.url ?? request, origin).pathname;
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      addAll: async (urls) => urls.forEach((url) => store.set(url, { url, cached: true })),
      put: async (request, response) => store.set(key(request), response),
      match: async (request) => store.get(key(request)),
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (request) => [...stores.values()].map((store) => store.get(key(request))).find(Boolean),
  };
  const fetch = async (request) => {
    network.requests.push(key(request));
    if (!network.online) throw new TypeError('Failed to fetch');
    return { url: key(request), ok: true };
  };
  const self = {
    location: { origin },
    addEventListener: (type, listener) => { listeners[type] = listener; },
    skipWaiting() {},
    clients: { claim: async () => {} },
  };
  vm.runInNewContext(readFileSync(publicFile('sw.js'), 'utf8'), { self, caches, fetch, URL });

  const run = async (type) => {
    let pending;
    listeners[type]({ waitUntil: (promise) => { pending = promise; } });
    await pending;
  };
  // Returns undefined when the worker leaves the request to the browser.
  const request = async (url, { method = 'GET', mode = 'cors' } = {}) => {
    let response;
    listeners.fetch({
      request: { url: new URL(url, origin).href, method, mode },
      respondWith: (value) => { response = value; },
    });
    return response;
  };
  const cached = () => [...stores.values()].flatMap((store) => [...store.keys()]);
  return { network, stores, run, request, cached };
}

test('the service worker precaches only static files that exist', async () => {
  const sw = worker();
  await sw.run('install');
  assert.ok(sw.cached().includes('/offline.html'));
  for (const url of sw.cached()) assert.ok(existsSync(publicFile(url)), url);
});

test('the service worker never touches or caches API requests', async () => {
  const sw = worker();
  await sw.run('install');
  const before = sw.cached();
  for (const online of [true, false]) {
    sw.network.online = online;
    assert.equal(await sw.request('/api/expenses'), undefined);
    assert.equal(await sw.request('/api/auth/refresh', { method: 'POST' }), undefined);
    // Even an API address opened as a page.
    assert.equal(await sw.request('/api/export', { mode: 'navigate' }), undefined);
  }
  assert.deepEqual(sw.cached(), before);
  assert.deepEqual(sw.network.requests, []);
});

test('pages come from the network, and offline show a notice without being cached', async () => {
  const sw = worker();
  await sw.run('install');
  const before = sw.cached();
  assert.equal((await sw.request('/gastos', { mode: 'navigate' })).url, '/gastos');
  assert.deepEqual(sw.cached(), before);
  sw.network.online = false;
  assert.equal((await sw.request('/gastos', { mode: 'navigate' })).url, '/offline.html');
  assert.equal(await sw.request('/_next/static/chunks/a.js'), undefined);
});

test('a new service worker drops its old caches and leaves others alone', async () => {
  const sw = worker();
  sw.stores.set('vitalis-shell-v0', new Map());
  sw.stores.set('other', new Map());
  await sw.run('install');
  await sw.run('activate');
  assert.equal(sw.stores.has('vitalis-shell-v0'), false);
  assert.equal(sw.stores.has('other'), true);
  assert.equal(sw.stores.size, 2);
});

test('the service worker is registered only in production, never in next dev', () => {
  for (const [env, expected] of [['production', ['/sw.js']], ['development', []], ['test', []]]) {
    const registered = [];
    const { registerServiceWorker } = compile('src/shared/lib/register-service-worker.ts', {
      process: { env: { NODE_ENV: env } },
      navigator: { serviceWorker: { register: async (url) => registered.push(url) } },
    });
    registerServiceWorker();
    assert.deepEqual(registered, expected, env);
  }
});

test('a browser without service workers, or that refuses one, is not an error', async () => {
  const load = (navigator) =>
    compile('src/shared/lib/register-service-worker.ts', { process: { env: { NODE_ENV: 'production' } }, navigator })
      .registerServiceWorker;
  assert.doesNotThrow(load({}));
  load({ serviceWorker: { register: async () => { throw new Error('insecure context'); } } })();
  await new Promise((resolve) => setImmediate(resolve));
});
