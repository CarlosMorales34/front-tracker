'use client';

import { FormEvent, ReactNode, useState } from 'react';
import { Modal, ModalCancelButton } from '../../../shared/components/ui/Modal';
import styles from '../../../shared/components/ui/ui.module.css';

interface DebtFormShellProps {
  title: string;
  submitLabel: string;
  onClose: () => void;
  // Returns why the form cannot be saved, or saves it.
  onSubmit: () => string | Promise<unknown>;
  // Present only when editing something that can be removed.
  onDelete?: () => Promise<unknown>;
  children: ReactNode;
}

// The shared frame of the debt and payment forms: the fields come as children.
export function DebtFormShell({ title, submitLabel, onClose, onSubmit, onDelete, children }: DebtFormShellProps) {
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);

  const run = async (action: () => Promise<unknown>) => {
    setSaving(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : 'No se pudo guardar el cambio.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    const result = onSubmit();
    if (typeof result === 'string') setError(result);
    else void run(() => result);
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={handleSubmit} className={styles.modalForm} noValidate>
        {children}
        <div className={styles.modalActions}>
          {error && <p role="alert" className={styles.modalError}>{error}</p>}
          {onDelete && (
            <button type="button" className={styles.modalDeleteLink} disabled={isSaving} onClick={() => void run(onDelete)}>
              Eliminar
            </button>
          )}
          <ModalCancelButton className={styles.modalCancelButton}>Cancelar</ModalCancelButton>
          <button type="submit" className={styles.modalPrimaryButton} disabled={isSaving}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
