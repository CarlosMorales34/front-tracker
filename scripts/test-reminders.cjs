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

const { buildReminders, previousDay } = require('../src/features/reminders/utils/reminders.ts');
const { loadReminders } = require('../src/features/reminders/services/reminders.api.ts');
const { deliverNotifications, setNotificationsEnabled, areNotificationsEnabled } = require(
  '../src/features/reminders/services/notifications.ts'
);
const { dismissReminder, pendingReminders } = require('../src/features/reminders/services/dismissed.ts');
const { enqueueMutation, setQueueSession, discardMutation } = require('../src/shared/lib/offline/mutation-queue.ts');

const empty = { today: '2026-12-28', cards: [], payments: [], missingScheduleDate: null };
const card = (extra) => ({ id: 'c1', name: 'Azul', dueDay: 15, cutOffDay: null, amountOwed: 100, ...extra });

test('card cut-off and due dates are reminded from 3 days before, including today and across a year', () => {
  const reminders = buildReminders({ ...empty, cards: [card({ cutOffDay: 28, dueDay: 31 })] });
  assert.deepEqual(
    reminders.map((r) => [r.kind, r.id, r.detail]),
    [
      ['card_cutoff', 'card-cutoff:c1:2026-12-28', 'Corta hoy'],
      ['card_due', 'card-due:c1:2026-12-31', 'Vence en 3 días'],
    ],
  );
  assert.equal(buildReminders({ ...empty, today: '2026-12-31', cards: [card({ dueDay: 1 })] })[0].detail, 'Vence mañana');
  assert.deepEqual(buildReminders({ ...empty, cards: [card({ dueDay: 1 })] }), [], 'four days away is too early');
});

test('a card reminder that cannot be computed is silent', () => {
  assert.deepEqual(buildReminders({ ...empty, cards: [card({ dueDay: 30, amountOwed: 0 })] }), [], 'nothing owed');
  for (const dueDay of [null, undefined, 0, 32, 1.5]) {
    assert.deepEqual(buildReminders({ ...empty, cards: [card({ dueDay, cutOffDay: dueDay })] }), [], `day ${dueDay}`);
  }
  assert.deepEqual(buildReminders({ ...empty, cards: null, payments: null }), []);
});

const payment = (extra) => ({ type: 'scheduled', id: 'f1', name: 'Renta', date: '2026-12-29', status: 'pending', mode: 'auto', ...extra });

test('scheduled payments are reminded from 3 days before', () => {
  const payments = [payment({}), payment({ id: 'f3', name: 'Lejos', date: '2027-01-15' })];
  assert.deepEqual(buildReminders({ ...empty, payments }), [
    {
      id: 'fixed:f1:2026-12-29',
      kind: 'fixed_expense',
      title: 'Gasto fijo: Renta',
      detail: 'Se cobra mañana',
      href: '/gastos',
    },
  ]);
});

test('a manual payment is reminded until it is marked or skipped, also when overdue', () => {
  const details = (extra) =>
    buildReminders({ ...empty, payments: [payment({ mode: 'manual', date: '2026-12-28', ...extra })] }).map((r) => r.detail);

  assert.deepEqual(details({}), ['Vence hoy']);
  assert.deepEqual(details({ status: 'overdue', date: '2026-11-02' }), ['Pago vencido']);
  assert.deepEqual(details({ status: 'paid' }), []);
  assert.deepEqual(details({ status: 'skipped' }), []);
  assert.deepEqual(details({ type: 'credit_card' }), []);
  assert.deepEqual(details({ mode: 'auto', status: 'paid' }), ['Cobro de hoy']);
});

test('a missing schedule for yesterday is reminded', () => {
  assert.equal(previousDay('2027-01-01'), '2026-12-31');
  assert.equal(previousDay('2028-03-01'), '2028-02-29');
  const [reminder] = buildReminders({ ...empty, missingScheduleDate: '2026-12-27' });
  assert.equal(reminder.id, 'schedule:2026-12-27');
  assert.equal(reminder.href, '/actividades');
});

function token(userId) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'HS256' })}.${part({ id: userId, exp: 2_000_000_000 })}.signature`;
}

function server(t, responses) {
  const state = { online: true, urls: [] };
  t.mock.method(globalThis, 'fetch', async (url) => {
    state.urls.push(url);
    if (!state.online) throw new TypeError('Failed to fetch');
    const match = Object.keys(responses).find((prefix) => url.startsWith(prefix));
    if (!match) return Response.json({ message: 'boom' }, { status: 500 });
    return Response.json(responses[match]);
  });
  return state;
}

const ROUTINES = '/api/fixed-routines?date=2026-12-27';
const LOGS = '/api/activity-logs?from=2026-12-27&to=2026-12-27';
const all = { hasActivities: true, hasFinance: true, hasHealth: true };
const data = {
  '/api/credit-cards': [card({ dueDay: 29 })],
  '/api/payment-plan': { periods: [] },
  [ROUTINES]: [{ id: 'r1', times: [] }],
  [LOGS]: [],
  '/api/activities': [],
};
const load = (modules = all) => loadReminders(token('u1'), modules, '2026-12-28');
const kinds = (reminders) => reminders.map((r) => r.kind);

test('reminders come from fresh server data of the enabled modules', async (t) => {
  const state = server(t, data);
  assert.deepEqual(kinds(await load()), ['card_due', 'schedule']);
  assert.deepEqual(kinds(await load({ ...all, hasFinance: false })), ['schedule']);
  assert.deepEqual(kinds(await load({ ...all, hasActivities: false })), ['card_due']);
  assert.ok(![...values.keys()].some((key) => key.startsWith('vitalis:cache:')), 'nothing is cached');
  state.online = false;
  assert.deepEqual(await load(), [], 'offline: silent, never from old data');
});

test('a logged yesterday, or nothing to log, is not reminded', async (t) => {
  const none = { ...all, hasFinance: false };
  server(t, { ...data, [ROUTINES]: [{ id: 'r1', times: [{ start: '08:00' }] }] });
  assert.deepEqual(await load(none), []);
  t.mock.restoreAll();
  server(t, { ...data, [LOGS]: [{ id: 'l1' }] });
  assert.deepEqual(await load(none), []);
  t.mock.restoreAll();
  server(t, { ...data, [ROUTINES]: [] });
  assert.deepEqual(await load(none), [], 'no routines and no activities');
  t.mock.restoreAll();
  server(t, { ...data, [ROUTINES]: [], '/api/activities': [{ id: 'a1' }] });
  assert.deepEqual(kinds(await load(none)), ['schedule']);
});

test('one source failing silences only its own reminders', async (t) => {
  const { [LOGS]: _logs, ...broken } = data;
  server(t, broken);
  assert.deepEqual(kinds(await load()), ['card_due']);
});

test('changes still waiting to sync silence the reminders', async (t) => {
  server(t, data);
  const auth = token('u1');
  setQueueSession(auth);
  enqueueMutation('/api/activities/a1/log', 'PUT', '{}', { Authorization: `Bearer ${auth}` });
  assert.deepEqual(await load(), []);
  discardMutation(JSON.parse(values.get('vitalis:mutation-queue'))[0].id);
  setQueueSession(null);
});

test('browser notifications are off until enabled, per account', () => {
  assert.equal(areNotificationsEnabled('u1'), false);
  setNotificationsEnabled('u1', true);
  assert.equal(areNotificationsEnabled('u1'), true);
  assert.equal(areNotificationsEnabled('u2'), false);
  setNotificationsEnabled('u1', false);
  assert.equal(areNotificationsEnabled('u1'), false);
});

test('each reminder notifies at most once per day, per account', async () => {
  const shown = [];
  const show = async (reminder) => void shown.push(reminder.id);
  const a = { id: 'a', title: 'A', detail: 'a' };
  const b = { id: 'b', title: 'B', detail: 'b' };
  await deliverNotifications('u1', [a], '2026-12-28', show);
  await deliverNotifications('u1', [a, b], '2026-12-28', show);
  assert.deepEqual(shown, ['a', 'b']);
  await deliverNotifications('u2', [a], '2026-12-28', show);
  await deliverNotifications('u1', [a], '2026-12-29', show);
  assert.deepEqual(shown, ['a', 'b', 'a', 'a']);
});

test('without storage nothing is notified, since once a day cannot be kept', async (t) => {
  t.mock.method(storage, 'setItem', () => {
    throw new Error('quota');
  });
  const shown = [];
  await deliverNotifications('u9', [{ id: 'a' }], '2026-12-28', async (r) => void shown.push(r.id));
  assert.deepEqual(shown, []);
});

test('only a manual payment still unpaid can be paid from its reminder', () => {
  const [manual, automatic] = buildReminders({
    ...empty,
    currency: 'MXN',
    payments: [payment({ mode: 'manual', amount: 500 }), payment({ id: 'f2', amount: 90 })],
  });
  assert.deepEqual(manual.payment, { expenseId: 'f1', date: '2026-12-29', amount: 500, currency: 'MXN' });
  assert.equal(automatic.payment, undefined);
});

test('a reminder marked as done stays hidden for that user only', () => {
  const reminders = [{ id: 'card-due:c1:2026-12-29' }, { id: 'card-due:c1:2027-01-29' }];
  dismissReminder('done-user', reminders[0].id);
  assert.deepEqual(pendingReminders('done-user', reminders), [reminders[1]], 'next month is a new one');
  assert.deepEqual(pendingReminders('someone-else', reminders), reminders);
});
