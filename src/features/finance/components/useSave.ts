import { useCallback, useState } from 'react';
import { QUEUED_NOTICE, saveOrQueue } from '../utils/save';

// `save` devuelve true cuando el cambio quedó en la cola sin conexión: no
// recargar en ese caso, el servidor todavía no lo conoce.
export function useSave() {
  const [notice, setNotice] = useState<string | null>(null);
  const save = useCallback(async (action: () => Promise<unknown>) => {
    const queued = await saveOrQueue(action);
    setNotice(queued ? QUEUED_NOTICE : null);
    return queued;
  }, []);
  return { notice, save };
}
