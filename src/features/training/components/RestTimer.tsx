'use client';

import { Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { formatMMSS } from '../utils/workout-format';
import {
  REST_STEP_SECONDS,
  clampRestSeconds,
  createRestAudio,
  loadRestSeconds,
  remainingSeconds,
  saveRestSeconds,
  signalRestDone,
} from '../utils/rest-timer';
import styles from './training.module.css';

export interface RestTimerHandle {
  // Call from the tap itself: phones only allow sound that starts from one.
  start: () => void;
}

// Countdown between sets. Lives only while the workout form is open.
export function RestTimer({ ref }: { ref?: Ref<RestTimerHandle> }) {
  const [seconds, setSeconds] = useState(loadRestSeconds);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [done, setDone] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (endsAt === null) return;
    const tick = setInterval(() => {
      const current = Date.now();
      if (current < endsAt) {
        setNow(current);
        return;
      }
      clearInterval(tick);
      setEndsAt(null);
      setDone(true);
      signalRestDone(audioRef.current);
    }, 250);
    return () => clearInterval(tick);
  }, [endsAt]);

  useEffect(() => () => {
    void audioRef.current?.close();
  }, []);

  const adjust = (delta: number) => {
    const next = clampRestSeconds(seconds + delta);
    setSeconds(next);
    saveRestSeconds(next);
    setDone(false);
  };

  const start = () => {
    audioRef.current = createRestAudio(audioRef.current);
    const current = Date.now();
    setNow(current);
    setEndsAt(current + seconds * 1000);
    setDone(false);
  };

  useImperativeHandle(ref, () => ({ start }));

  const running = endsAt !== null;

  return (
    <div className={styles.restTimer}>
      <span className={styles.restLabel} role="status">{done ? '¡Descanso terminado!' : 'Descanso'}</span>
      <button type="button" className={styles.restStep} aria-label="Menos descanso" disabled={running} onClick={() => adjust(-REST_STEP_SECONDS)}>
        −
      </button>
      <span className={styles.restTime} role="timer">{formatMMSS(running ? remainingSeconds(endsAt, now) : seconds)}</span>
      <button type="button" className={styles.restStep} aria-label="Más descanso" disabled={running} onClick={() => adjust(REST_STEP_SECONDS)}>
        +
      </button>
      {running ? (
        <button type="button" className={styles.timerButton} aria-label="Detener descanso" onClick={() => setEndsAt(null)}>
          Detener
        </button>
      ) : (
        <button type="button" className={`${styles.timerButton} ${styles.timerButtonPrimary}`} aria-label="Iniciar descanso" onClick={start}>
          Iniciar
        </button>
      )}
    </div>
  );
}
