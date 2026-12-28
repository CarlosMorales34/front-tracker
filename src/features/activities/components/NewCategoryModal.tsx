'use client';

import { FormEvent, useState } from 'react';
import { CATEGORY_COLOR_SWATCHES } from '../constants/category-colors';
import styles from './activities.module.css';
import { Modal } from '../../../shared/components/ui/Modal';
import { FAILED_SAVE_NOTICE, confirmDiscard } from '../utils/save';

interface NewCategoryModalProps {
  onClose: () => void;
  onCreate: (name: string, color: string) => Promise<boolean>;
}

export function NewCategoryModal({ onClose, onCreate }: NewCategoryModalProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(CATEGORY_COLOR_SWATCHES[0]);

  const [isSaving, setIsSaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const hasUnsavedChanges = name.trim() !== '' || color !== CATEGORY_COLOR_SWATCHES[0];
  const handleCancel = () => {
    if (confirmDiscard(hasUnsavedChanges)) onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || isSaving) return;
    setIsSaving(true);
    setHasFailed(false);
    // On success the parent closes the modal.
    if (!(await onCreate(name.trim(), color))) {
      setHasFailed(true);
      setIsSaving(false);
    }
  };

  return (
    <Modal title="Nueva categoría" onClose={onClose} hasUnsavedChanges={hasUnsavedChanges}>
      <form onSubmit={handleSubmit} className={styles.modalForm} data-tour="category-modal-form">
        <label className={styles.modalLabel}>
          Nombre
          <input
            className={styles.modalInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. Salud mental"
            autoFocus
            data-tour="category-name-input"
          />
        </label>

        <span className={styles.modalLabel}>Color</span>
        <div className={styles.swatchRow}>
          {CATEGORY_COLOR_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              className={styles.swatch}
              style={{ background: swatch }}
              data-selected={swatch === color}
              onClick={() => setColor(swatch)}
              aria-label={`Color ${swatch}`}
            />
          ))}
        </div>

        {hasFailed && <p className={styles.cardNote} role="alert">{FAILED_SAVE_NOTICE}</p>}

        <div className={styles.modalActions}>
          <button type="button" className={styles.modalCancelButton} onClick={handleCancel}>
            Cancelar
          </button>
          <button type="submit" className={styles.modalPrimaryButton} disabled={isSaving}>
            Crear categoría
          </button>
        </div>
      </form>
    </Modal>
  );
}
