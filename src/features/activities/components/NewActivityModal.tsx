'use client';

import { FormEvent, useState } from 'react';
import styles from './activities.module.css';
import { Modal } from '../../../shared/components/ui/Modal';
import { FAILED_SAVE_NOTICE, confirmDiscard } from '../utils/save';

interface NewActivityModalProps {
  categoryName: string;
  onClose: () => void;
  onCreate: (name: string) => Promise<boolean>;
}

export function NewActivityModal({ categoryName, onClose, onCreate }: NewActivityModalProps) {
  const [name, setName] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const hasUnsavedChanges = name.trim() !== '';
  const handleCancel = () => {
    if (confirmDiscard(hasUnsavedChanges)) onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || isSaving) return;
    setIsSaving(true);
    setHasFailed(false);
    // On success the parent closes the modal.
    if (!(await onCreate(name.trim()))) {
      setHasFailed(true);
      setIsSaving(false);
    }
  };

  return (
    <Modal title={`Nueva actividad en ${categoryName}`} onClose={onClose} hasUnsavedChanges={hasUnsavedChanges}>
      <form onSubmit={handleSubmit} className={styles.modalForm} data-tour="activity-modal-form">
        <label className={styles.modalLabel}>
          Nombre
          <input
            className={styles.modalInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. Journaling"
            autoFocus
            data-tour="activity-name-input"
          />
        </label>

        {hasFailed && <p className={styles.cardNote} role="alert">{FAILED_SAVE_NOTICE}</p>}

        <div className={styles.modalActions}>
          <button type="button" className={styles.modalCancelButton} onClick={handleCancel}>
            Cancelar
          </button>
          <button type="submit" className={styles.modalPrimaryButton} disabled={isSaving}>
            Crear actividad
          </button>
        </div>
      </form>
    </Modal>
  );
}
