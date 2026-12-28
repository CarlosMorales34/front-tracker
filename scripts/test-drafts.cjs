const assert = require('node:assert/strict');
const { test, beforeEach } = require('node:test');

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const { saveDraft, loadDraft, clearDraft, setDraftOwner } = require('../src/shared/lib/local-draft.ts');

beforeEach(() => {
  store.clear();
  setDraftOwner(null);
});

test('a draft is only visible to the account that wrote it', () => {
  setDraftOwner('ana');
  saveDraft('new-workout', { note: 'ana' });
  setDraftOwner('beto');
  assert.equal(loadDraft('new-workout'), null);
  clearDraft('new-workout');
  setDraftOwner('ana');
  assert.deepEqual(loadDraft('new-workout').value, { note: 'ana' });
});

test('without a signed-in account nothing is written or read', () => {
  store.set('vitalis:draft:new-workout', JSON.stringify({ value: { note: 'old' }, savedAt: 1 }));
  assert.equal(loadDraft('new-workout'), null);
  saveDraft('other', { note: 'x' });
  assert.equal(store.size, 1);
});

test('a draft saved before accounts were separated is not served to anyone', () => {
  store.set('vitalis:draft:new-workout', JSON.stringify({ value: { note: 'old' }, savedAt: 1 }));
  setDraftOwner('ana');
  assert.equal(loadDraft('new-workout'), null);
});
