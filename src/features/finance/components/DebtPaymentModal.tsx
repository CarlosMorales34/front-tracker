'use client';

import { useState } from 'react';
import styles from '../../../shared/components/ui/ui.module.css';
import { getTodayIso } from '../../../shared/lib/week';
import { DebtPaymentInput, DebtPaymentRecord } from '../types/debts.types';
import { parseDebtPaymentForm } from '../utils/debts';
import { DebtFormShell } from './DebtFormShell';

interface DebtPaymentModalProps {
  currencySymbol: string;
  debtName: string;
  // Given a payment, it edits that one.
  payment?: DebtPaymentRecord;
  onClose: () => void;
  onSave: (input: DebtPaymentInput) => Promise<unknown>;
  onDelete?: () => Promise<unknown>;
}

export function DebtPaymentModal({ currencySymbol, debtName, payment, onClose, onSave, onDelete }: DebtPaymentModalProps) {
  const [date, setDate] = useState(() => payment?.date ?? getTodayIso());
  const [amount, setAmount] = useState(payment ? String(payment.amount) : '');
  const [interestAmount, setInterestAmount] = useState(payment?.interestAmount ? String(payment.interestAmount) : '');

  const submit = () => {
    const parsed = parseDebtPaymentForm({ date, amount, interestAmount });
    return parsed.problem ?? onSave(parsed.input!);
  };

  return (
    <DebtFormShell
      title={payment ? `Editar abono · ${debtName}` : `Abono a ${debtName}`}
      submitLabel={payment ? 'Guardar' : 'Registrar'}
      onClose={onClose}
      onSubmit={submit}
      onDelete={onDelete}
    >
      <label className={styles.modalLabel}>
        Fecha del abono
        <input className={styles.modalInput} type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      </label>
      <label className={styles.modalLabel}>
        Abono total ({currencySymbol})
        <input
          className={styles.modalInput}
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          autoFocus={!payment}
        />
      </label>
      <label className={styles.modalLabel}>
        De eso, interés ({currencySymbol}, opcional)
        <input
          className={styles.modalInput}
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={interestAmount}
          onChange={(event) => setInterestAmount(event.target.value)}
        />
      </label>
      <p className={styles.cardNote}>El interés no baja la deuda. Este registro no mueve tu cartera.</p>
    </DebtFormShell>
  );
}
