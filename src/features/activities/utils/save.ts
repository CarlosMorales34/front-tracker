import { OfflineQueuedError } from '../../../shared/lib/api-client';

export const OFFLINE_SAVE_NOTICE = 'Guardado en este dispositivo. Se sincronizará cuando vuelva la conexión.';
export const FAILED_SAVE_NOTICE = 'No se pudo guardar el cambio. Inténtalo de nuevo.';

export type SaveResult<T> = { queued: false; value: T } | { queued: true; value: undefined };

// A change queued while offline is saved, pending sync: not an error.
export async function attemptSave<T>(action: () => Promise<T>): Promise<SaveResult<T>> {
  try {
    return { queued: false, value: await action() };
  } catch (error) {
    if (error instanceof OfflineQueuedError) return { queued: true, value: undefined };
    throw error;
  }
}

export function confirmDiscard(hasUnsavedChanges: boolean): boolean {
  return !hasUnsavedChanges || window.confirm('Tienes cambios sin guardar. ¿Quieres descartarlos?');
}
