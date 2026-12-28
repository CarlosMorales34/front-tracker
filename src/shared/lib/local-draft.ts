// Autoguardado de formularios largos (ej. sesión de entrenamiento en vivo)
// en localStorage -- protege contra perder lo escrito si el usuario cierra
// o recarga la pestaña por accidente. Falla en silencio si localStorage no
// está disponible (modo privado, cuota llena): el autoguardado es una
// mejora, no debe romper el formulario.
const DRAFT_PREFIX = 'vitalis:draft:';

// Drafts belong to one account: on a shared device another user must not see
// them. AuthContext sets the owner; without one nothing is read or written.
let owner: string | null = null;

export function setDraftOwner(userId: string | null): void {
  owner = userId;
}

function storageKey(key: string): string | null {
  return owner ? `${DRAFT_PREFIX}${owner}:${key}` : null;
}

interface StoredDraft<T> {
  value: T;
  savedAt: number;
}

export function saveDraft<T>(key: string, value: T): void {
  const target = storageKey(key);
  if (!target) return;
  try {
    const payload: StoredDraft<T> = { value, savedAt: Date.now() };
    localStorage.setItem(target, JSON.stringify(payload));
  } catch {
    // no-op
  }
}

export function loadDraft<T>(key: string): StoredDraft<T> | null {
  const target = storageKey(key);
  if (!target) return null;
  try {
    const raw = localStorage.getItem(target);
    return raw ? (JSON.parse(raw) as StoredDraft<T>) : null;
  } catch {
    return null;
  }
}

export function clearDraft(key: string): void {
  const target = storageKey(key);
  if (!target) return;
  try {
    localStorage.removeItem(target);
  } catch {
    // no-op
  }
}
