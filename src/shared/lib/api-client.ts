import { cacheGet, cacheSet } from './offline/response-cache';
import { enqueueMutation, requestUserId, setQueueSession } from './offline/mutation-queue';

// Rutas relativas (mismo origen) -- next.config.js proxea /api/* al backend
// server-side, así el browser nunca hace un fetch cross-origin y la cookie
// httpOnly de refresh_token viaja como first-party sin importar el
// host/puerto (localhost, IP de LAN desde el celular, lo que sea).

// Lanzada cuando una mutación (POST/PUT/PATCH/DELETE) no pudo llegar al
// servidor por falta de red y se encoló para reintentarse sola al
// reconectar (ver offline/mutation-queue.ts). Los call sites que quieran
// tratar esto como "guardado, pendiente de sincronizar" en vez de un error
// real pueden distinguirla con `error instanceof OfflineQueuedError`.
export class OfflineQueuedError extends Error {
  readonly queued = true as const;

  constructor() {
    super('Sin conexión: el cambio se guardó en este dispositivo y se sincronizará solo cuando vuelva la red.');
    this.name = 'OfflineQueuedError';
  }
}

// fetch() rechaza con un TypeError genérico ("Failed to fetch") cuando no
// hay red o el host no responde -- a diferencia de una respuesta HTTP de
// error (4xx/5xx), que sí llega como Response normal y ya se maneja aparte
// más abajo (!response.ok). Solo lo primero es "sin conexión".
function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError;
}

async function parseBody<T>(response: Response): Promise<T> {
  // POST /api/auth/logout (y otros 204) responde sin body; response.json()
  // sobre un body vacío tira un SyntaxError, así que lo cortamos antes.
  if (response.status === 204 || response.status === 205) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

const NOT_SAVED_MESSAGE = 'No se pudo guardar el cambio en este dispositivo. Conserva el formulario e inténtalo al recuperar la conexión.';

// Queues a change, or fails loudly: only a change written to the device may be
// reported as saved.
function queueOrThrow(url: string, method: string, body: string | undefined, headers: Record<string, string>): never {
  if (!enqueueMutation(url, method, body, headers)) throw new Error(NOT_SAVED_MESSAGE);
  throw new OfflineQueuedError();
}

export interface ApiFetchOptions {
  // Must include the user id. Without it the cache is keyed by the token's user.
  offlineCacheKey?: string;
  timeoutMs?: number;
  queueOffline?: boolean | 'before-send';
  // false: the response is never stored nor served from the device.
  offlineCache?: false;
}

export async function apiFetch<T>(path: string, init?: RequestInit, options?: ApiFetchOptions): Promise<T> {
  if (options?.timeoutMs === undefined) return request<T>(path, init, options);
  const controller = new AbortController();
  const cancel = () => controller.abort(init?.signal?.reason);
  if (init?.signal?.aborted) cancel();
  else init?.signal?.addEventListener('abort', cancel, { once: true });
  const deadline = new DOMException('Request timed out', 'TimeoutError');
  const timeout = setTimeout(() => controller.abort(deadline), options.timeoutMs);
  try {
    return await request<T>(path, { ...init, signal: controller.signal }, options, deadline);
  } finally {
    clearTimeout(timeout);
    init?.signal?.removeEventListener('abort', cancel);
  }
}

async function request<T>(path: string, init?: RequestInit, options?: ApiFetchOptions, deadline?: DOMException): Promise<T> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const url = path;
  const headers = { 'Content-Type': 'application/json', ...init?.headers } as Record<string, string>;

  if (method === 'GET') {
    // No known account, no cache: it could belong to someone else.
    const userId = requestUserId(headers);
    const cacheKey =
      options?.offlineCache === false ? null : (options?.offlineCacheKey ?? (userId ? `user:${userId}:${path}` : null));
    try {
      const response = await fetch(url, { ...init, headers });
      if (!response.ok) {
        const body = await response.json().catch(() => ({ message: response.statusText }));
        throw new Error(body.message ?? 'Request failed');
      }
      const data = await parseBody<T>(response);
      if (cacheKey && !init?.signal?.aborted) cacheSet(cacheKey, data);
      return data;
    } catch (error) {
      // Sin red: si hay una respuesta ya vista para este mismo path (con su
      // query string) y esta misma cuenta, se sirve esa en vez de romper la pantalla -- datos
      // viejos son mejor que ninguno mientras no hay conexión.
      const timedOut = deadline !== undefined && init?.signal?.reason === deadline;
      if (timedOut || (!init?.signal?.aborted && isNetworkError(error))) {
        const cached = cacheKey ? cacheGet<T>(cacheKey) : null;
        if (cached !== null) return cached;
      }
      throw error;
    }
  }

  // Los endpoints de auth nunca se encolan: reintentar un login/refresh
  // viejo cuando vuelva la red no tiene sentido y debe fallar de inmediato
  // para que el usuario reintente a mano.
  const isAuthEndpoint = path.startsWith('/api/auth/');

  // Logging out stops queued replays, even if the request itself fails.
  if (path === '/api/auth/logout') setQueueSession(null);

  if (!isAuthEndpoint && options?.queueOffline === 'before-send' && typeof navigator !== 'undefined' && navigator.onLine === false) {
    init?.signal?.throwIfAborted();
    queueOrThrow(url, method, init?.body as string | undefined, headers);
  }

  try {
    const response = await fetch(url, { ...init, headers });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(body.message ?? 'Request failed');
    }
    return await parseBody<T>(response);
  } catch (error) {
    if (deadline !== undefined && init?.signal?.reason === deadline) throw deadline;
    if (!isAuthEndpoint && options?.queueOffline !== false && options?.queueOffline !== 'before-send' && !init?.signal?.aborted && isNetworkError(error)) {
      queueOrThrow(url, method, init?.body as string | undefined, headers);
    }
    throw error;
  }
}
