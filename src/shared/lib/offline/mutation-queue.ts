// Cola de escrituras (POST/PUT/PATCH/DELETE) que fallaron por falta de red,
// persistida en localStorage para sobrevivir un reload. Se reintenta en
// orden (FIFO) al reconectar -- ver api-client.ts para dónde se encola y
// OfflineIndicator.tsx para dónde se muestra/dispara el flush.
const QUEUE_KEY = 'vitalis:mutation-queue';

export interface QueuedMutation {
  id: string;
  url: string;
  method: string;
  body: string | undefined;
  // Never includes Authorization: the token is added at replay time from the
  // live session, so it is never written to the device.
  headers: Record<string, string>;
  createdAt: number;
  // Account that made the change; null only for old entries with no token.
  userId: string | null;
  // Set when the server rejected the change. It stays here (in its original
  // position) until the user retries or discards it.
  failure?: { status: number | null; message: string };
}

const UNKNOWN_OWNER = { status: null, message: 'No se sabe a qué cuenta pertenece este cambio.' };

interface Session {
  userId: string;
  token: string;
  expiresAt: number;
}

let session: Session | null = null;

function decodeSession(token: string): Session | null {
  try {
    const payload = token.split('.')[1];
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof claims.id !== 'string') return null;
    return { userId: claims.id, token, expiresAt: typeof claims.exp === 'number' ? claims.exp : 0 };
  } catch {
    return null;
  }
}

function splitAuthorization(headers: Record<string, string>) {
  const rest: Record<string, string> = {};
  let token: string | null = null;
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === 'authorization') token = value.replace(/^Bearer\s+/i, '');
    else rest[name] = value;
  }
  return { rest, token };
}

// Account a request is made for, from its Authorization header.
export function requestUserId(headers: Record<string, string>): string | null {
  const { token } = splitAuthorization(headers);
  return (token && decodeSession(token)?.userId) || null;
}

// null means the stored queue cannot be read: callers must not overwrite it.
function readQueue(): QueuedMutation[] | null {
  let entries: QueuedMutation[];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    entries = JSON.parse(raw) as QueuedMutation[];
    if (!Array.isArray(entries)) return null;
  } catch {
    return null;
  }
  if (entries.every((entry) => entry.userId !== undefined)) return entries;

  // Entries from the previous format carried the token and no user id.
  const migrated = entries.map((entry) => {
    if (entry.userId !== undefined) return entry;
    const { rest, token } = splitAuthorization(entry.headers ?? {});
    const userId = (token && decodeSession(token)?.userId) || null;
    return { ...entry, headers: rest, userId, ...(userId ? {} : { failure: UNKNOWN_OWNER }) };
  });
  writeQueue(migrated);
  return migrated;
}

function writeQueue(queue: QueuedMutation[]): boolean {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    return true;
  } catch {
    return false;
  }
}

function updateQueue(change: (queue: QueuedMutation[]) => QueuedMutation[]): boolean {
  const queue = readQueue();
  if (!queue || !writeQueue(change(queue))) return false;
  notifyQueueChange();
  return true;
}

// Pub/sub minimalista para que OfflineIndicator se refresque cuando la cola
// cambia, sin depender de un state manager global.
type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeQueue(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Fires when the last pending change has been sent, so a screen can reload what
// the server now holds.
export function subscribeQueueDrained(listener: Listener): () => void {
  let pending = getQueueLength();
  return subscribeQueue(() => {
    const now = getQueueLength();
    const drained = pending > 0 && now === 0;
    pending = now;
    if (drained) listener();
  });
}

function notifyQueueChange(): void {
  listeners.forEach((listener) => listener());
}

// Tells the queue whose changes it may send, and with which token. Kept in
// memory only; null (logout) stops all replays.
export function setQueueSession(accessToken: string | null): void {
  const next = accessToken ? decodeSession(accessToken) : null;
  // A token renewed by the queue is newer than the one a screen still holds.
  if (next && session?.userId === next.userId && next.expiresAt < session.expiresAt) return;
  session = next;
  notifyQueueChange();
}

// crypto.randomUUID only exists in secure contexts, so not over LAN http.
function createId(): string {
  return crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function enqueueMutation(
  url: string,
  method: string,
  body: string | undefined,
  headers: Record<string, string>,
): boolean {
  const { rest, token } = splitAuthorization(headers);
  const userId = (token ? decodeSession(token)?.userId : session?.userId) ?? null;
  const mutation: QueuedMutation = {
    id: createId(),
    url,
    method,
    body,
    headers: rest,
    createdAt: Date.now(),
    userId,
    ...(userId ? {} : { failure: UNKNOWN_OWNER }),
  };
  return updateQueue((queue) => [...queue, mutation]);
}

// Pending changes of the current account.
export function getQueueLength(): number {
  return (readQueue() ?? []).filter((m) => !m.failure && m.userId === session?.userId).length;
}

// Rejected changes of the current account, plus those with no known owner.
export function getFailedMutations(): QueuedMutation[] {
  if (!session) return [];
  return (readQueue() ?? []).filter((m) => m.failure && (m.userId === null || m.userId === session?.userId));
}

export function retryMutation(id: string): boolean {
  if (!session) return false;
  const { userId } = session;
  const updated = updateQueue((queue) =>
    queue.map((m) => (m.id === id ? { ...m, userId: m.userId ?? userId, failure: undefined } : m)),
  );
  if (updated) void flushQueue();
  return updated;
}

export function discardMutation(id: string): boolean {
  return updateQueue((queue) => queue.filter((m) => m.id !== id));
}

// Renews the access token with the refresh cookie (same call as authApi.refresh,
// not imported to avoid a cycle with api-client).
async function renewSession(userId: string): Promise<boolean> {
  const response = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
  if (!response.ok) return false;
  const { accessToken } = (await response.json()) as { accessToken: string };
  const next = decodeSession(accessToken);
  // The cookie may now belong to another account, or the user logged out.
  if (next?.userId !== userId || session?.userId !== userId) return false;
  session = next;
  return true;
}

// One flush at a time across tabs: they all read the same queue, so two of them
// would send the same change twice.
const LOCK_NAME = 'vitalis:mutation-queue';
const LOCK_KEY = `${QUEUE_KEY}:lock`;
const LEASE_MS = 60_000; // long enough for a throttled background tab to renew
const HEARTBEAT_MS = 5_000;
const LOCK_POLL_MS = 250;
const LOCK_SETTLE_MS = 50;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function readLease(): { owner: string; expiresAt: number } | null {
  try {
    return JSON.parse(localStorage.getItem(LOCK_KEY) || 'null');
  } catch {
    return null;
  }
}

function writeLease(owner: string): boolean {
  try {
    localStorage.setItem(LOCK_KEY, JSON.stringify({ owner, expiresAt: Date.now() + LEASE_MS }));
    return true;
  } catch {
    return false;
  }
}

const ownsLease = (owner: string) => readLease()?.owner === owner;

// Web Locks only exists in secure contexts (not over plain http on a LAN
// address), so without it tabs take turns through a lease in localStorage.
async function withQueueLock(task: () => Promise<void>): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    await navigator.locks.request(LOCK_NAME, task);
    return;
  }
  const owner = createId();
  for (;;) {
    if ((readLease()?.expiresAt ?? 0) > Date.now()) {
      await wait(LOCK_POLL_MS);
      continue;
    }
    // Storage full: sync anyway, sending is what frees space.
    if (!writeLease(owner)) break;
    await wait(LOCK_SETTLE_MS); // another tab may have written at the same time
    if (ownsLease(owner)) break;
  }
  const heartbeat = setInterval(() => {
    if (ownsLease(owner)) writeLease(owner);
  }, HEARTBEAT_MS);
  try {
    await task();
  } finally {
    clearInterval(heartbeat);
    if (ownsLease(owner)) localStorage.removeItem(LOCK_KEY);
  }
}

let isFlushing = false;

// Sends the current account's changes in order. Only a successful response
// removes one. No network, 429 or 5xx stops and keeps everything; 401 renews the
// session once; any other 4xx marks the change as failed and moves on.
export async function flushQueue(): Promise<void> {
  if (isFlushing || !session || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  isFlushing = true;
  try {
    await withQueueLock(sendPending);
  } catch {
    // No network: everything stays queued for the next attempt.
  } finally {
    isFlushing = false;
    // Another tab may have sent them while this one waited for its turn.
    notifyQueueChange();
  }
}

async function sendPending(): Promise<void> {
  let renewed = false;
  // Re-read on every step: changes can be added, retried or discarded meanwhile.
  while (session) {
    const { userId, token } = session;
    const mutation = readQueue()?.find((m) => m.userId === userId && !m.failure);
    if (!mutation) break;

    const response = await fetch(mutation.url, {
      method: mutation.method,
      body: mutation.body,
      headers: { ...mutation.headers, Authorization: `Bearer ${token}` },
      credentials: 'include',
    });

    if (response.ok) {
      // If it cannot be removed, stop rather than send it again and again.
      if (!updateQueue((queue) => queue.filter((m) => m.id !== mutation.id))) break;
    } else if (response.status === 401) {
      if (renewed || !(await renewSession(userId))) break;
      renewed = true;
    } else if (response.status >= 400 && response.status < 500 && response.status !== 429) {
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      const failure = { status: response.status, message: body?.message ?? response.statusText };
      if (!updateQueue((queue) => queue.map((m) => (m.id === mutation.id ? { ...m, failure } : m)))) break;
    } else {
      break;
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void flushQueue());
}
