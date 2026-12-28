const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { test } = require('node:test');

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

const values = new Map();
const storage = {
  get length() { return values.size; },
  key: (index) => [...values.keys()][index] ?? null,
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: (key) => values.delete(key),
};
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
globalThis.window = { addEventListener() {} };

const { exportFileName, importSummary, readImportFile, MAX_IMPORT_BYTES } = require(
  '../src/features/data-transfer/utils/data-file.ts'
);
const { dataTransferApi } = require('../src/features/data-transfer/services/data-transfer.api.ts');

const fileOf = (text, size = text.length) => ({ size, text: async () => text });
const valid = JSON.stringify({ app: 'vitalis', version: 1, tables: {} });

function token(userId) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'HS256' })}.${part({ id: userId, exp: 2_000_000_000 })}.signature`;
}

test('the download is named after the local day', () => {
  assert.equal(exportFileName('2026-12-28'), 'vitalis-datos-2026-12-28.json');
});

test('only a vitalis export of a sensible size is sent', async () => {
  assert.deepEqual(await readImportFile(fileOf(valid)), JSON.parse(valid));
  await assert.rejects(readImportFile(fileOf('nope')), /no es un archivo de datos de vitalis/);
  await assert.rejects(readImportFile(fileOf('{"app":"other"}')), /no es un archivo de datos de vitalis/);
  await assert.rejects(readImportFile(fileOf('null')), /no es un archivo de datos de vitalis/);
  await assert.rejects(readImportFile(fileOf(valid, MAX_IMPORT_BYTES + 1)), /demasiado grande/);
});

test('the result says how much was added and how much was already there', () => {
  assert.equal(importSummary({ added: 3, skipped: 2 }), 'Se agregaron 3 registros. 2 ya estaban y no se tocaron.');
  assert.equal(importSummary({ added: 1, skipped: 0 }), 'Se agregó 1 registro.');
  assert.equal(importSummary({ added: 0, skipped: 1 }), 'No había nada nuevo: 1 ya estaba y no se tocó.');
  assert.equal(importSummary({ added: 0, skipped: 0 }), 'El archivo no tiene registros.');
});

test('the export is never kept on the device, nor served from it', async (t) => {
  let online = true;
  t.mock.method(globalThis, 'fetch', async () => {
    if (!online) throw new TypeError('Failed to fetch');
    return Response.json({ app: 'vitalis' });
  });
  assert.deepEqual(await dataTransferApi.export(token('u1')), { app: 'vitalis' });
  assert.equal(values.size, 0);
  online = false;
  await assert.rejects(dataTransferApi.export(token('u1')), TypeError);
});

test('an import without connection fails instead of waiting in the queue', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(dataTransferApi.import(JSON.parse(valid), token('u1')), TypeError);
  assert.equal(values.size, 0);
});

// The front's proxy cuts request bodies over 10 MB; data compresses well.
test('the import travels compressed, so a large file fits through the proxy', async (t) => {
  let sent;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    sent = init;
    return Response.json({ added: 0, skipped: 0 });
  });
  const data = { app: 'vitalis', version: 1, pad: 'x'.repeat(12 * 1024 * 1024) };
  await dataTransferApi.import(data, token('u1'));
  assert.equal(sent.headers['Content-Encoding'], 'gzip');
  assert.equal(sent.headers['Content-Type'], 'application/json');
  assert.ok(sent.body.size < 1024 * 1024);
  const inflated = new Response(sent.body.stream().pipeThrough(new DecompressionStream('gzip')));
  assert.deepEqual(await inflated.json(), data);
});

test('a browser that cannot compress says so instead of sending too much', async (t) => {
  const original = globalThis.CompressionStream;
  globalThis.CompressionStream = undefined;
  t.after(() => (globalThis.CompressionStream = original));
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls += 1;
    return Response.json({ added: 0, skipped: 0 });
  });
  await dataTransferApi.import(JSON.parse(valid), token('u1'));
  await assert.rejects(dataTransferApi.import({ pad: 'x'.repeat(11 * 1024 * 1024) }, token('u1')), /demasiado grande/);
  assert.equal(calls, 1);
});
