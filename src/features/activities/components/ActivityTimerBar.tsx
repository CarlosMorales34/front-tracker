import { useEffect, useState } from 'react';
import { ActivityTimer, clockNow, elapsedLabel, elapsedMinutes, needsEndTime } from '../utils/timer';
import styles from './activities.module.css';

interface ActivityTimerBarProps {
  timer: ActivityTimer;
  activityName: string;
  isBusy: boolean;
  onStop: (end: { date: string; time: string }) => void;
  onCancel: () => void;
}

export function ActivityTimerBar({ timer, activityName, isBusy, onStop, onCancel }: ActivityTimerBarProps) {
  const [now, setNow] = useState(() => new Date());
  // 'YYYY-MM-DDTHH:MM' while the end of a forgotten stopwatch is being asked.
  const [endInput, setEndInput] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const interval = setInterval(tick, 15_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const minutes = elapsedMinutes(timer, now);

  const stop = () => {
    const current = new Date();
    if (needsEndTime(elapsedMinutes(timer, current))) {
      setEndInput(`${timer.date}T${timer.time}`);
      return;
    }
    onStop(clockNow(current));
  };

  return (
    <div className={styles.timerBar} role="status">
      <div>
        <strong>{activityName}</strong>
        <p className={styles.cardNote}>
          Desde las {timer.time} · {elapsedLabel(minutes)}
        </p>
      </div>
      {endInput === null ? (
        <div className={styles.timerBarActions}>
          <button type="button" className={styles.timerBarStop} disabled={isBusy} onClick={stop}>
            Detener
          </button>
          <button type="button" className={styles.timerBarDiscard} disabled={isBusy} onClick={onCancel}>
            Descartar
          </button>
        </div>
      ) : (
        <div className={styles.timerBarActions}>
          <label className={styles.cardNote}>
            Lleva más de 16 h. ¿Cuándo terminaste?
            <input
              type="datetime-local"
              className={styles.routineTimeInput}
              value={endInput}
              onChange={(event) => setEndInput(event.target.value)}
            />
          </label>
          <button
            type="button"
            className={styles.timerBarStop}
            disabled={isBusy || !endInput}
            onClick={() => onStop({ date: endInput.slice(0, 10), time: endInput.slice(11, 16) })}
          >
            Guardar
          </button>
          <button type="button" className={styles.timerBarDiscard} disabled={isBusy} onClick={onCancel}>
            Descartar
          </button>
        </div>
      )}
    </div>
  );
}
