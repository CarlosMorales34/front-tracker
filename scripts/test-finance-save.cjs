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

const { OfflineQueuedError } = require('../src/shared/lib/api-client.ts');
const { saveOrQueue } = require('../src/features/finance/utils/save.ts');

test('a save that reached the server is not reported as pending', async () => {
  assert.equal(await saveOrQueue(async () => 'ok'), false);
});

test('a save queued offline counts as saved, pending sync, so the form closes', async () => {
  assert.equal(
    await saveOrQueue(async () => {
      throw new OfflineQueuedError();
    }),
    true,
  );
});

test('a rejected save still fails, so the form stays open', async () => {
  await assert.rejects(
    saveOrQueue(async () => {
      throw new Error('Monto inválido');
    }),
    /Monto inválido/,
  );
});
