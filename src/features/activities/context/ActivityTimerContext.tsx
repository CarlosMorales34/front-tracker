'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import { useAuth } from '../../auth/context/AuthContext';
import { ActivityTimerBar } from '../components/ActivityTimerBar';
import styles from '../components/activities.module.css';
import { activitiesApi } from '../services/activities.api';
import { ActivityTimer, clockNow } from '../utils/timer';

interface TimerState {
  // False without the migration: the stopwatch stays hidden.
  available: boolean;
  timer: (ActivityTimer & { activityName?: string }) | null;
}

interface ActivityTimerContextValue extends TimerState {
  isBusy: boolean;
  // Grows each time a stopwatch may have written hours.
  savedVersion: number;
  start: (activityId: string) => void;
}

const ActivityTimerContext = createContext<ActivityTimerContextValue>({
  available: false,
  timer: null,
  isBusy: false,
  savedVersion: 0,
  start: () => {},
});

export const useActivityTimer = () => useContext(ActivityTimerContext);

// Owns the running stopwatch and shows its bar on every screen.
export function ActivityTimerProvider({ children }: { children: ReactNode }) {
  const { accessToken, modules } = useAuth();
  const confirm = useConfirm();
  const [state, setState] = useState<TimerState>({ available: false, timer: null });
  const [isBusy, setBusy] = useState(false);
  const [savedVersion, setSavedVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const hidden = modules?.hasActivities === false;

  const load = useCallback(async () => {
    if (!accessToken || hidden) return;
    try {
      setState(await activitiesApi.getTimer(accessToken));
    } catch {
      // The screens work without the stopwatch.
    }
  }, [accessToken, hidden]);

  useEffect(() => {
    void load();
    // It may have been started or stopped on another device.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  const run = async (action: () => Promise<unknown>, writes: boolean) => {
    if (isBusy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      if (writes) setSavedVersion((version) => version + 1);
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? `Cronómetro: ${failure.message}` : 'No se pudo usar el cronómetro.');
    } finally {
      await load();
      setBusy(false);
    }
  };

  // Starting one while another runs stops and saves that one.
  const start = (activityId: string) =>
    void run(() => activitiesApi.startTimer({ activityId, ...clockNow() }, accessToken), state.timer !== null);

  const stop = (end: { date: string; time: string }) =>
    void run(() => activitiesApi.stopTimer(end, accessToken), true);

  const cancel = async () => {
    const ok = await confirm({
      title: 'Descartar cronómetro',
      message: 'El tiempo de este cronómetro no se guardará.',
      confirmLabel: 'Sí, descartar',
    });
    if (ok) await run(() => activitiesApi.cancelTimer(accessToken), false);
  };

  return (
    <ActivityTimerContext.Provider value={{ ...state, isBusy, savedVersion, start }}>
      {!hidden && error && <p className={styles.cardNote} role="alert">{error}</p>}
      {!hidden && state.timer && (
        <ActivityTimerBar
          timer={state.timer}
          activityName={state.timer.activityName ?? 'Actividad'}
          isBusy={isBusy}
          onStop={stop}
          onCancel={() => void cancel()}
        />
      )}
      {children}
    </ActivityTimerContext.Provider>
  );
}
