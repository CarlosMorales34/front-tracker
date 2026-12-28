'use client';

import { FormEvent, useState } from 'react';
import { Modal } from '../../../shared/components/ui/Modal';
import { ActivityGoal } from '../types/activities.types';
import { FAILED_SAVE_NOTICE, confirmDiscard } from '../utils/save';
import styles from './activities.module.css';

// Same order as the app's week: Saturday to Friday.
const WEEKDAYS = [
  { day: 6, label: 'SÁB' },
  { day: 0, label: 'DOM' },
  { day: 1, label: 'LUN' },
  { day: 2, label: 'MAR' },
  { day: 3, label: 'MIÉ' },
  { day: 4, label: 'JUE' },
  { day: 5, label: 'VIE' },
];

interface ActivityGoalModalProps {
  activityName: string;
  goal: ActivityGoal | null;
  onClose: () => void;
  // weeklyHours null removes the goal.
  onSave: (weeklyHours: number | null, restDays: number[]) => Promise<boolean>;
}

export function ActivityGoalModal({ activityName, goal, onClose, onSave }: ActivityGoalModalProps) {
  const initialHours = goal ? String(goal.weeklyHours) : '';
  const initialRestDays = goal?.restDays ?? [];
  const [hours, setHours] = useState(initialHours);
  const [restDays, setRestDays] = useState<number[]>(initialRestDays);
  const [isSaving, setIsSaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const hasUnsavedChanges =
    hours !== initialHours || [...restDays].sort().join() !== [...initialRestDays].sort().join();
  const weeklyHours = Number(hours);
  const isValid = weeklyHours > 0 && weeklyHours <= 168 && restDays.length < 7;

  const save = async (value: number | null) => {
    setIsSaving(true);
    setHasFailed(false);
    if (!(await onSave(value, restDays))) {
      setHasFailed(true);
      setIsSaving(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isValid && !isSaving) void save(weeklyHours);
  };

  const toggleDay = (day: number) =>
    setRestDays((prev) => (prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day]));

  return (
    <Modal title={`Meta semanal de ${activityName}`} onClose={onClose} hasUnsavedChanges={hasUnsavedChanges}>
      <form onSubmit={handleSubmit} className={styles.modalForm}>
        <label className={styles.modalLabel}>
          Horas por semana
          <input
            type="number"
            inputMode="decimal"
            min="0.5"
            max="168"
            step="0.5"
            className={styles.modalInput}
            value={hours}
            onChange={(event) => setHours(event.target.value)}
            autoFocus
          />
        </label>

        <div className={styles.modalLabel}>
          Días de descanso
          <div className={styles.suggestionDaysRow}>
            {WEEKDAYS.map(({ day, label }) => (
              <button
                key={day}
                type="button"
                className={styles.suggestionDayChip}
                data-selected={restDays.includes(day)}
                aria-pressed={restDays.includes(day)}
                onClick={() => toggleDay(day)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className={styles.cardNote}>Un día de descanso no cuenta como atraso.</p>

        {hasFailed && <p className={styles.cardNote} role="alert">{FAILED_SAVE_NOTICE}</p>}

        <div className={styles.modalActions}>
          {goal ? (
            <button type="button" className={styles.modalCancelButton} onClick={() => void save(null)} disabled={isSaving}>
              Quitar meta
            </button>
          ) : (
            <button
              type="button"
              className={styles.modalCancelButton}
              onClick={() => {
                if (confirmDiscard(hasUnsavedChanges)) onClose();
              }}
            >
              Cancelar
            </button>
          )}
          <button type="submit" className={styles.modalPrimaryButton} disabled={!isValid || isSaving}>
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}
