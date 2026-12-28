'use client';

import { useRef, useState } from 'react';
import { Modal } from '../../../shared/components/ui/Modal';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { WeekDetail } from '../types/weekly-log.types';
import styles from './weekly-log.module.css';

interface WeekDetailModalProps {
  detail: WeekDetail;
  onClose: () => void;
  onSaveNotes: (notes: string) => Promise<void>;
}

export function WeekDetailModal({ detail, onClose, onSaveNotes }: WeekDetailModalProps) {
  const [notes, setNotes] = useState(detail.notes);
  const [saveFailed, setSaveFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const savingRef = useRef(false);

  // The X, a tap outside and "Cerrar" all come here, so none of them drops a note.
  const handleClose = async () => {
    if (notes === detail.notes) {
      onClose();
      return;
    }
    if (savingRef.current) return;
    savingRef.current = true;
    try {
      await onSaveNotes(notes);
    } catch {
      setSaveFailed(true);
      // Modal has already faded out after the X or the backdrop: mount it again.
      setAttempt((current) => current + 1);
    } finally {
      savingRef.current = false;
    }
  };

  const deltaLabel =
    detail.deltaVsPreviousWeek === null
      ? 'Primera semana registrada'
      : `${detail.deltaVsPreviousWeek >= 0 ? '+' : ''}${Math.round(detail.deltaVsPreviousWeek)} pts vs. semana anterior`;

  return (
    <Modal key={attempt} title={`Semana ${detail.weekNumber} · ${detail.rangeLabel}`} onClose={handleClose} hasUnsavedChanges={false}>
      <div className={styles.detailStatRow}>
        <span className={styles.detailBigStat}>{Math.round(detail.percent ?? 0)}%</span>
        <span className={styles.detailMeta}>{deltaLabel}</span>
      </div>

      <p className={uiStyles.cardLabel} style={{ marginTop: '0.9rem' }}>
        Horas por categoría
      </p>
      {detail.categoryHours.length === 0 ? (
        <p className={uiStyles.cardNote}>Sin datos.</p>
      ) : (
        detail.categoryHours.map((cat) => (
          <div key={cat.categoryId} className={styles.detailCatRow}>
            <span className={styles.detailCatDot} style={{ background: cat.color }} />
            <span style={{ flex: 1 }}>{cat.name}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{cat.hours}h</span>
          </div>
        ))
      )}

      <p className={uiStyles.cardLabel} style={{ marginTop: '0.9rem' }}>
        Actividades top
      </p>
      {detail.topActivities.length === 0 ? (
        <p className={uiStyles.cardNote}>Sin datos.</p>
      ) : (
        detail.topActivities.map((activity) => (
          <div key={activity.name} className={styles.detailActivityRow}>
            <span style={{ flex: 1 }}>{activity.name}</span>
            <span style={{ color: 'var(--color-text-secondary)', fontVariantNumeric: 'tabular-nums' }}>{activity.hours}h</span>
          </div>
        ))
      )}

      <label className={uiStyles.modalLabel} style={{ marginTop: '0.9rem' }}>
        Notas / reflexión
        <textarea
          className={uiStyles.modalInput}
          rows={3}
          placeholder="¿Qué funcionó esta semana? ¿Qué ajustar?"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </label>

      {saveFailed && (
        <p className={uiStyles.cardNote} role="alert" style={{ color: 'var(--color-danger)' }}>
          No se pudo guardar la nota. Tu texto sigue aquí: inténtalo de nuevo.
        </p>
      )}

      <div className={uiStyles.modalActions}>
        {saveFailed && (
          <button type="button" className={uiStyles.modalCancelButton} onClick={onClose}>
            Descartar cambios
          </button>
        )}
        <button type="button" className={uiStyles.modalPrimaryButton} onClick={handleClose}>
          Cerrar
        </button>
      </div>
    </Modal>
  );
}
