// Caché de la última respuesta exitosa de cada GET, para poder mostrar
// datos ya vistos si la red falla (ver api-client.ts). No es una caché con
// invalidación/expiración -- simplemente el último dato bueno conocido, se
// sobreescribe en cada GET exitoso. Cada clave incluye la cuenta que vio la
// respuesta (ver api-client.ts): nunca se sirve a otra.
const CACHE_PREFIX = 'vitalis:cache:';

// The old format keyed by path alone, so nobody knows whose data those are.
function dropUnscopedEntries(): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
    for (const key of keys) {
      if (key?.startsWith(`${CACHE_PREFIX}/`)) localStorage.removeItem(key);
    }
  } catch {
    // Storage unavailable: nothing can be read from it either.
  }
}

if (typeof window !== 'undefined') dropUnscopedEntries();

export function cacheGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function cacheSet<T>(key: string, value: T): void {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // localStorage lleno o no disponible (modo privado) -- la caché es una
    // mejora, no debe romper la app si falla.
  }
}
