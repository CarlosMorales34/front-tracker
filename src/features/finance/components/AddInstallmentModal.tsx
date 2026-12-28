'use client';

import { FormEvent, useState } from 'react';
import { Modal, ModalCancelButton } from '../../../shared/components/ui/Modal';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { getTodayIso } from '../../../shared/lib/week';
import { CreateCardInstallmentInput } from '../types/finance.types';
import styles from './finance.module.css';

interface AddInstallmentModalProps {
  cardName: string;
  currencySymbol: string;
  onClose: () => void;
  onCreate: (input: CreateCardInstallmentInput) => Promise<void>;
}

export function AddInstallmentModal({ cardName, currencySymbol, onClose, onCreate }: AddInstallmentModalProps) {
  const [name, setName] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [months, setMonths] = useState('12');
  const [purchaseDate, setPurchaseDate] = useState(getTodayIso());
  const [paid, setPaid] = useState('0');
  const [alreadyInBalance, setAlreadyInBalance] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const input = {
      name: name.trim(),
      totalAmount: Number(totalAmount),
      months: Number(months),
      purchaseDate,
      paidInstallments: Number(paid) || 0,
      alreadyInBalance,
    };
    if (!input.name || !(input.totalAmount > 0)) return setError('Captura el nombre y el total de la compra.');
    if (!Number.isInteger(input.months) || input.months < 2 || input.months > 60) return setError('Los meses van de 2 a 60.');
    if (!Number.isInteger(input.paidInstallments) || input.paidInstallments < 0 || input.paidInstallments >= input.months) {
      return setError('Las mensualidades pagadas deben ser menos que los meses.');
    }
    setSaving(true);
    setError(null);
    try {
      await onCreate(input);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la compra.');
      setSaving(false);
    }
  };

  return (
    <Modal title={`Compra a meses · ${cardName}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className={uiStyles.modalForm}>
        <label className={uiStyles.modalLabel}>
          Qué compraste
          <input className={uiStyles.modalInput} value={name} maxLength={150} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <label className={uiStyles.modalLabel}>
          Total de la compra ({currencySymbol})
          <input
            className={uiStyles.modalInput}
            type="number"
            step="0.01"
            min="0"
            value={totalAmount}
            onChange={(e) => setTotalAmount(e.target.value)}
          />
        </label>
        <label className={uiStyles.modalLabel}>
          Meses sin intereses
          <input className={uiStyles.modalInput} type="number" min={2} max={60} value={months} onChange={(e) => setMonths(e.target.value)} />
        </label>
        <label className={uiStyles.modalLabel}>
          Fecha de compra
          <input
            className={uiStyles.modalInput}
            type="date"
            max={getTodayIso()}
            value={purchaseDate}
            onChange={(e) => setPurchaseDate(e.target.value)}
          />
        </label>
        <label className={uiStyles.modalLabel}>
          Mensualidades ya pagadas
          <input className={uiStyles.modalInput} type="number" min={0} value={paid} onChange={(e) => setPaid(e.target.value)} />
        </label>
        <label className={styles.checkRow}>
          <input type="checkbox" checked={alreadyInBalance} onChange={(e) => setAlreadyInBalance(e.target.checked)} />
          <span>Lo que falta de esta compra ya está sumado en &quot;Por pagar&quot;</span>
        </label>
        <p className={uiStyles.cardNote}>
          {alreadyInBalance ? 'No cambia "Por pagar".' : 'Lo que falta por pagar se sumará a "Por pagar" de la tarjeta.'}
        </p>
        {error && (
          <p className={uiStyles.cardNote} style={{ color: 'var(--color-danger)' }} role="alert">
            {error}
          </p>
        )}
        <div className={uiStyles.modalActions}>
          <ModalCancelButton className={uiStyles.modalCancelButton}>Cancelar</ModalCancelButton>
          <button type="submit" className={uiStyles.modalPrimaryButton} disabled={isSaving}>
            Agregar
          </button>
        </div>
      </form>
    </Modal>
  );
}
