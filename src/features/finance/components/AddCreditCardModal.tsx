'use client';

import { FormEvent, useState } from 'react';
import { Modal, ModalCancelButton } from '../../../shared/components/ui/Modal';
import styles from '../../../shared/components/ui/ui.module.css';
import { CreateCreditCardInput } from '../types/finance.types';

interface AddCreditCardModalProps {
  currencySymbol: string;
  onClose: () => void;
  onCreate: (input: CreateCreditCardInput) => Promise<void>;
}

export function AddCreditCardModal({ currencySymbol, onClose, onCreate }: AddCreditCardModalProps) {
  const [name, setName] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [dueDay, setDueDay] = useState('1');
  const [cutOffDay, setCutOffDay] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [amountOwed, setAmountOwed] = useState('0');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const parsedLimit = Number(creditLimit);
    const parsedDay = Number(dueDay);
    const parsedOwed = Number(amountOwed) || 0;
    if (!name.trim() || !Number.isFinite(parsedLimit) || parsedLimit <= 0) return;
    if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31) return;
    const parsedCutOff = cutOffDay === '' ? null : Number(cutOffDay);
    if (parsedCutOff !== null && (!Number.isInteger(parsedCutOff) || parsedCutOff < 1 || parsedCutOff > 31)) return;
    setSaving(true);
    setError(null);
    try {
      await onCreate({ name: name.trim(), creditLimit: parsedLimit, dueDay: parsedDay, cutOffDay: parsedCutOff, amountOwed: parsedOwed });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la tarjeta.');
      setSaving(false);
    }
  };

  return (
    <Modal title="Nueva tarjeta de crédito" onClose={onClose}>
      <form onSubmit={handleSubmit} className={styles.modalForm}>
        <label className={styles.modalLabel}>
          Nombre
          <input
            className={styles.modalInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. BBVA Oro"
            autoFocus
          />
        </label>
        <label className={styles.modalLabel}>
          Línea de crédito ({currencySymbol})
          <input
            className={styles.modalInput}
            type="number"
            step="0.01"
            value={creditLimit}
            onChange={(event) => setCreditLimit(event.target.value)}
            placeholder="0"
          />
        </label>
        <label className={styles.modalLabel}>
          Día de corte (opcional)
          <input
            className={styles.modalInput}
            type="number"
            min={1}
            max={31}
            step={1}
            value={cutOffDay}
            onChange={(event) => setCutOffDay(event.target.value)}
            placeholder="Ej. 5"
          />
        </label>
        <label className={styles.modalLabel}>
          Día límite de pago
          <input
            className={styles.modalInput}
            type="number"
            min={1}
            max={31}
            step={1}
            value={dueDay}
            onChange={(event) => setDueDay(event.target.value)}
          />
        </label>
        <label className={styles.modalLabel}>
          Por pagar actual ({currencySymbol})
          <input
            className={styles.modalInput}
            type="number"
            step="0.01"
            value={amountOwed}
            onChange={(event) => setAmountOwed(event.target.value)}
            placeholder="0"
          />
        </label>
        {error && (
          <p className={styles.cardNote} style={{ color: 'var(--color-danger)' }} role="alert">
            {error}
          </p>
        )}
        <div className={styles.modalActions}>
          <ModalCancelButton className={styles.modalCancelButton}>
            Cancelar
          </ModalCancelButton>
          <button type="submit" className={styles.modalPrimaryButton} disabled={isSaving}>
            Agregar
          </button>
        </div>
      </form>
    </Modal>
  );
}
