'use client';

import { useState } from 'react';
import styles from '../../../shared/components/ui/ui.module.css';
import { Debt, DebtInput } from '../types/debts.types';
import { parseDebtForm } from '../utils/debts';
import { DebtFormShell } from './DebtFormShell';

interface DebtModalProps {
  currencySymbol: string;
  // Given a debt, it edits that one.
  debt?: Debt;
  onClose: () => void;
  onSave: (input: DebtInput) => Promise<unknown>;
  onDelete?: () => Promise<unknown>;
}

export function DebtModal({ currencySymbol, debt, onClose, onSave, onDelete }: DebtModalProps) {
  const [name, setName] = useState(debt?.name ?? '');
  const [amount, setAmount] = useState(debt ? String(debt.amount) : '');
  const [annualRate, setAnnualRate] = useState(debt?.annualRate != null ? String(debt.annualRate) : '');
  const [monthlyPayment, setMonthlyPayment] = useState(debt?.monthlyPayment != null ? String(debt.monthlyPayment) : '');

  const submit = () => {
    const parsed = parseDebtForm({ name, amount, annualRate, monthlyPayment });
    return parsed.problem ?? onSave(parsed.input!);
  };

  const number = (label: string, value: string, onChange: (next: string) => void) => (
    <label className={styles.modalLabel}>
      {label}
      <input
        className={styles.modalInput}
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );

  return (
    <DebtFormShell
      title={debt ? 'Editar deuda' : 'Nueva deuda'}
      submitLabel={debt ? 'Guardar' : 'Agregar'}
      onClose={onClose}
      onSubmit={submit}
      onDelete={onDelete}
    >
      <label className={styles.modalLabel}>
        Nombre
        <input
          className={styles.modalInput}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ej. Préstamo del auto"
          maxLength={100}
          autoFocus
        />
      </label>
      {number(`Monto de la deuda (${currencySymbol})`, amount, setAmount)}
      {number('Tasa de interés anual (%, opcional)', annualRate, setAnnualRate)}
      {number(`Pago mensual (${currencySymbol}, opcional)`, monthlyPayment, setMonthlyPayment)}
    </DebtFormShell>
  );
}
