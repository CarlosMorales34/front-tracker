'use client';

import { useState } from 'react';
import { Modal, ModalCancelButton } from '../../../shared/components/ui/Modal';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { compareExtra, formatMonths, Payoff } from '../utils/debt-simulator';
import { formatMoney } from '../utils/outlook';
import styles from './finance.module.css';

interface DebtSimulatorModalProps {
  currencySymbol: string;
  // 0 = no debt captured; the field starts empty.
  initialBalance: number;
  initialRate?: number | null;
  initialPayment?: number | null;
  onClose: () => void;
}

// Blank is "not captured", never zero.
const figure = (value: string) => (value.trim() === '' ? NaN : Number(value));

export function DebtSimulatorModal({ currencySymbol, initialBalance, initialRate, initialPayment, onClose }: DebtSimulatorModalProps) {
  const [balance, setBalance] = useState(initialBalance > 0 ? String(initialBalance) : '');
  const [annualRate, setAnnualRate] = useState(initialRate != null ? String(initialRate) : '');
  const [payment, setPayment] = useState(initialPayment != null ? String(initialPayment) : '');
  const [extra, setExtra] = useState('');

  const input = { balance: figure(balance), annualRate: figure(annualRate), monthlyPayment: figure(payment) };
  const result = compareExtra(input, figure(extra));
  const money = (value: number) => formatMoney(value, currencySymbol);

  const describe = (label: string, payoff: Payoff, monthly: number) => (
    <div className={styles.simulatorResult}>
      <p className={styles.assetName}>
        {label} ({money(monthly)} al mes)
      </p>
      {payoff.status === 'paid' && (
        <>
          <p className={uiStyles.cardNote}>Terminas en {formatMonths(payoff.months)}</p>
          <p className={uiStyles.cardNote}>
            Intereses: {money(payoff.totalInterest)} · pagas en total {money(payoff.totalPaid)}
          </p>
        </>
      )}
      {payoff.status === 'never' && (
        <p className={uiStyles.cardNote} style={{ color: 'var(--color-danger)' }} role="alert">
          Este pago no cubre el interés del primer mes ({money(payoff.firstInterest)}): la deuda nunca bajaría.
        </p>
      )}
      {payoff.status === 'too_long' && (
        <p className={uiStyles.cardNote} style={{ color: 'var(--color-danger)' }} role="alert">
          Apenas cubre el interés ({money(payoff.firstInterest)}): tardarías más de 100 años.
        </p>
      )}
    </div>
  );

  const field = (label: string, value: string, onChange: (next: string) => void, autoFocus = false) => (
    <label className={uiStyles.modalLabel}>
      {label}
      <input
        className={uiStyles.modalInput}
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );

  return (
    // Nothing is saved, so closing never asks.
    <Modal title="Simulador de deuda" onClose={onClose} hasUnsavedChanges={false}>
      <form onSubmit={(event) => event.preventDefault()} className={uiStyles.modalForm}>
        {field(`Saldo (${currencySymbol})`, balance, setBalance, initialBalance <= 0)}
        {field('Tasa de interés anual (%)', annualRate, setAnnualRate)}
        {field(`Pago mensual (${currencySymbol})`, payment, setPayment)}
        {field(`Pago extra al mes (${currencySymbol}, opcional)`, extra, setExtra)}

        {!result && <p className={uiStyles.cardNote}>Captura saldo, tasa (0 si no cobra) y pago mensual.</p>}
        {result && describe('Con tu pago', result.base, input.monthlyPayment)}
        {result?.withExtra && describe('Con el extra', result.withExtra, input.monthlyPayment + figure(extra))}
        {result && result.savedMonths !== null && result.savedInterest !== null && (
          <p className={uiStyles.cardNote}>
            Con el extra ahorras {formatMonths(result.savedMonths)} y {money(result.savedInterest)} de intereses.
          </p>
        )}
        <p className={uiStyles.cardNote}>Es una estimación: no incluye IVA sobre intereses, comisiones ni cargos nuevos.</p>
        <div className={uiStyles.modalActions}>
          <ModalCancelButton className={uiStyles.modalCancelButton}>Cerrar</ModalCancelButton>
        </div>
      </form>
    </Modal>
  );
}
