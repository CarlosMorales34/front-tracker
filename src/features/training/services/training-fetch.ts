import { apiFetch } from '../../../shared/lib/api-client';

export interface TrainingReadContext {
  userId: string;
  signal?: AbortSignal;
}

const TRAINING_TIMEOUT_MS = 8_000;

export function trainingFetch<T>(
  path: string,
  token?: string | null,
  init?: RequestInit,
  context?: TrainingReadContext,
): Promise<T> {
  const isCatalog = path.startsWith('/api/exercise-catalog');
  const isRead = !init?.method || init.method === 'GET';
  const isWorkout = path === '/api/workouts' || (path.startsWith('/api/workouts/') && path !== '/api/workouts/settings');
  return apiFetch<T>(path, {
    ...init,
    signal: context?.signal,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  }, {
    timeoutMs: isRead || isCatalog || isWorkout ? TRAINING_TIMEOUT_MS : undefined,
    offlineCacheKey: context ? `training:${context.userId}:${path}` : undefined,
    // A write that was already sent might have committed; don't replay it.
    queueOffline: isCatalog ? false : isWorkout ? 'before-send' : true,
  });
}

export function trainingErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return 'El servidor tardó demasiado. Verifica si el cambio se guardó antes de reintentar.';
  }
  if (error instanceof TypeError) return `${fallback} Verifica si el cambio se guardó antes de reintentar.`;
  return error instanceof Error ? error.message : fallback;
}
