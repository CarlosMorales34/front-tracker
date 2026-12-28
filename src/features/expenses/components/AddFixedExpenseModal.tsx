'use client';

import { FormEvent, useState } from 'react';
import { Modal, ModalCancelButton } from '../../../shared/components/ui/Modal';
import styles from '../../../shared/components/ui/ui.module.css';
import { getTodayIso } from '../../../shared/lib/week';
import type { ChargeMode, ExpenseFrequency } from '../../finance/types/payment-plan.types';
import { FREQUENCY_LABELS } from '../../finance/utils/payment-plan';
import { CreateFixedMonthlyExpenseInput } from '../types/expenses.types';

type Ends = 'never' | 'date' | 'count';

interface AddFixedExpenseModalProps {
  currencySymbol: string;
  onClose: () => void;
  onCreate: (input: CreateFixedMonthlyExpenseInput) => Promise<void> | void;
}

// A scheduled expense: how often, from which date, and whether the app
// discounts it alone or waits for it to be marked as paid.
export function AddFixedExpenseModal({ currencySymbol, onClose, onCreate }: AddFixedExpenseModalProps) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<ExpenseFrequency>('monthly');
  const [startDate, setStartDate] = useState(getTodayIso);
  const [ends, setEnds] = useState<Ends>('never');
  const [endDate, setEndDate] = useState('');
  const [occurrences, setOccurrences] = useState('');
  const [chargeMode, setChargeMode] = useState<ChargeMode>('manual');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const parsedAmount = Number(amount);
    if (isSaving || !name.trim() || !(parsedAmount > 0) || !startDate) return;
    setSaving(true);
    setError(null);
    try {
      await onCreate({
        name: name.trim(),
        amount: parsedAmount,
        frequency,
        startDate,
        endDate: frequency !== 'once' && ends === 'date' ? endDate || null : null,
        ...(frequency !== 'once' && ends === 'count' ? { occurrences: Number(occurrences) } : {}),
        chargeMode,
        description: description.trim() || null,
      });
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : 'No se pudo guardar el pago.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Nuevo gasto programado" onClose={onClose}>
      <form onSubmit={handleSubmit} className={styles.modalForm}>
        <label className={styles.modalLabel}>
          Concepto
          <input
            className={styles.modalInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. Plan celular"
            autoFocus
          />
        </label>
        <label className={styles.modalLabel}>
          Monto ({currencySymbol})
          <input
            className={styles.modalInput}
            type="number"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="0"
          />
        </label>
        <label className={styles.modalLabel}>
          Se repite
          <select
            className={styles.modalInput}
            value={frequency}
            onChange={(event) => setFrequency(event.target.value as ExpenseFrequency)}
          >
            {Object.entries(FREQUENCY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className={styles.modalLabel}>
          {frequency === 'once' ? 'Fecha de pago' : 'Primer pago'}
          <input className={styles.modalInput} type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        {frequency !== 'once' && (
          <label className={styles.modalLabel}>
            Termina
            <select className={styles.modalInput} value={ends} onChange={(event) => setEnds(event.target.value as Ends)}>
              <option value="never">Sin fecha final</option>
              <option value="date">En una fecha</option>
              <option value="count">Después de varios pagos</option>
            </select>
          </label>
        )}
        {frequency !== 'once' && ends === 'date' && (
          <label className={styles.modalLabel}>
            Último pago
            <input
              className={styles.modalInput}
              type="date"
              min={startDate}
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              required
            />
          </label>
        )}
        {frequency !== 'once' && ends === 'count' && (
          <label className={styles.modalLabel}>
            Número de pagos
            <input
              className={styles.modalInput}
              type="number"
              min={1}
              max={360}
              step={1}
              value={occurrences}
              onChange={(event) => setOccurrences(event.target.value)}
              required
            />
          </label>
        )}
        <label className={styles.modalLabel}>
          Cómo se paga
          <select className={styles.modalInput} value={chargeMode} onChange={(event) => setChargeMode(event.target.value as ChargeMode)}>
            <option value="manual">Lo marco como pagado</option>
            <option value="auto">Se descuenta solo ese día</option>
          </select>
        </label>
        <label className={styles.modalLabel}>
          Descripción (opcional)
          <input
            className={styles.modalInput}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ej. Línea con AT&T, plan de 500 min"
          />
        </label>
        {error && <p role="alert">{error}</p>}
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
