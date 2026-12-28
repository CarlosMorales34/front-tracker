import { OfflineQueuedError } from '../../../shared/lib/api-client';

export const QUEUED_NOTICE = 'Guardado en este dispositivo. Se sincronizará cuando vuelva la red.';

// true = sin red, el cambio quedó en la cola: cuenta como guardado (cerrar el
// formulario, no reenviarlo). Cualquier otro error sigue fallando.
export async function saveOrQueue(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action();
    return false;
  } catch (error) {
    if (error instanceof OfflineQueuedError) return true;
    throw error;
  }
}
