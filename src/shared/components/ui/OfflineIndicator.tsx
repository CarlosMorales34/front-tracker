'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '../../../features/auth/context/AuthContext';
import {
  QueuedMutation,
  discardMutation,
  flushQueue,
  getFailedMutations,
  getQueueLength,
  retryMutation,
  setQueueSession,
  subscribeQueue,
} from '../../lib/offline/mutation-queue';
import { useConfirm } from './ConfirmProvider';
import styles from './ui.module.css';

const AREAS: [prefix: string, label: string][] = [
  ['/api/workout-routines', 'Rutina'],
  ['/api/workouts', 'Entrenamiento'],
  ['/api/exercise-catalog', 'Ejercicio'],
  ['/api/activity-categories', 'Categoría'],
  ['/api/activity-suggestions', 'Sugerencia'],
  ['/api/activities', 'Actividad'],
  ['/api/fixed-routines', 'Rutina fija'],
  ['/api/expenses', 'Gasto'],
  ['/api/finance', 'Finanzas'],
  ['/api/credit-cards', 'Tarjeta'],
  ['/api/body', 'Progreso corporal'],
  ['/api/weekly-log', 'Registro semanal'],
  ['/api/metric', 'Métrica'],
  ['/api/users', 'Ajustes'],
];

function describe({ url, method, createdAt }: QueuedMutation): string {
  const area = AREAS.find(([prefix]) => url.startsWith(prefix))?.[1] ?? 'Cambio';
  const action = method === 'POST' ? 'envío' : method === 'DELETE' ? 'eliminación' : 'edición';
  const date = new Date(createdAt).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
  return `${area}: ${action} del ${date}`;
}

// Banner global: cambios que no pudieron llegar al servidor (sin red) y
// quedaron encolados localmente (ver shared/lib/offline/mutation-queue.ts),
// más los que el servidor rechazó y esperan una decisión del usuario.
// Se re-renderiza solo cuando la cola cambia (pub/sub, sin polling) y
// dispara un intento de sincronizar apenas hay sesión -- cubre el caso de
// abrir la app ya conectado con pendientes de una sesión offline anterior.
export function OfflineIndicator() {
  const { accessToken } = useAuth();
  const confirm = useConfirm();
  const [count, setCount] = useState(0);
  const [failed, setFailed] = useState<QueuedMutation[]>([]);

  useEffect(() => {
    const sync = () => {
      setCount(getQueueLength());
      setFailed(getFailedMutations());
    };
    const unsubscribe = subscribeQueue(sync);
    if (accessToken) {
      setQueueSession(accessToken);
      void flushQueue();
    }
    sync();
    return unsubscribe;
  }, [accessToken]);

  const handleDiscard = async (mutation: QueuedMutation) => {
    const ok = await confirm({
      message: `Vas a descartar "${describe(mutation)}". Ese cambio no se guardará. ¿Estás seguro?`,
      confirmLabel: 'Sí, descartar',
    });
    if (ok) discardMutation(mutation.id);
  };

  return (
    <>
      {count > 0 && (
        <div className={styles.offlineBanner} role="status">
          {count === 1 ? '1 cambio pendiente de sincronizar' : `${count} cambios pendientes de sincronizar`}
        </div>
      )}

      {failed.length > 0 && (
        <section className={styles.card} style={{ borderColor: 'var(--color-danger)', marginBottom: '1rem' }}>
          <p className={styles.cardLabel} role="status">
            {failed.length === 1 ? '1 cambio con error' : `${failed.length} cambios con error`}
          </p>
          {failed.map((mutation) => (
            <div
              key={mutation.id}
              style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.9rem', marginTop: '0.6rem' }}
            >
              <div style={{ flex: '1 1 14rem' }}>
                <p style={{ margin: 0, fontSize: '0.85rem' }}>{describe(mutation)}</p>
                <p className={styles.cardNote}>{mutation.failure?.message}</p>
              </div>
              <button type="button" className={styles.modalCancelButton} onClick={() => retryMutation(mutation.id)}>
                Reintentar
              </button>
              <button type="button" className={styles.modalCancelButton} onClick={() => handleDiscard(mutation)}>
                Descartar
              </button>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
