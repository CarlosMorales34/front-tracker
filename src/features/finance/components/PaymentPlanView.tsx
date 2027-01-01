'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import { Spinner } from '../../../shared/components/ui/Spinner';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { AddFixedExpenseModal } from '../../expenses/components/AddFixedExpenseModal';
import { expensesApi } from '../../expenses/services/expenses.api';
import {
  CreateFixedMonthlyExpenseInput,
  FixedMonthlyExpense,
  UpdateFixedExpenseInput,
} from '../../expenses/types/expenses.types';
import { financeApi } from '../services/finance.api';
import { PaymentPeriod, PaymentPlan, PlannedPayment } from '../types/payment-plan.types';
import { formatMoney } from '../utils/outlook';
import { periodRange, periodTitle, shortDate, splitSettled, walletAfterPending } from '../utils/payment-plan';
import { FinanceTabs } from './FinanceTabs';
import { LoadError } from './LoadError';
import styles from './finance.module.css';

export function PaymentPlanView() {
  const { accessToken } = useAuth();
  const confirm = useConfirm();
  const [plan, setPlan] = useState<PaymentPlan | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [isAdding, setAdding] = useState(false);
  const [editing, setEditing] = useState<FixedMonthlyExpense | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    try {
      setPlan(await financeApi.getPaymentPlan(accessToken));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [accessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  // The figures come from the server, so it is asked again after each change.
  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : 'No se pudo guardar el cambio.');
    } finally {
      await load();
      setBusy(false);
    }
  };

  const occurrence = (item: PlannedPayment) => ({ expenseId: item.id, date: item.date });

  const toggle = (item: PlannedPayment) =>
    run(() =>
      item.status === 'paid' || item.status === 'skipped'
        ? financeApi.undoScheduledPayment(occurrence(item), accessToken)
        : financeApi.payScheduled(occurrence(item), accessToken),
    );

  const skip = async (item: PlannedPayment) => {
    const ok = await confirm({
      title: 'Omitir este pago',
      message: `"${item.name}" del ${shortDate(item.date)} no se descontará de tu cartera.`,
      confirmLabel: 'Sí, omitir',
    });
    if (ok) await run(() => financeApi.payScheduled({ ...occurrence(item), skip: true }, accessToken));
  };

  const create = async (input: CreateFixedMonthlyExpenseInput) => {
    await expensesApi.createFixed(input, accessToken);
    setAdding(false);
    await load();
  };

  // The plan only carries dates and amounts: the form needs the whole expense.
  const openEditor = (item: PlannedPayment) =>
    run(async () => {
      const found = (await expensesApi.listFixed(accessToken)).find((expense) => expense.id === item.id);
      if (!found) throw new Error('Este pago ya no existe.');
      setEditing(found);
    });

  const update = async (changes: UpdateFixedExpenseInput) => {
    if (editing && Object.keys(changes).length > 0) await expensesApi.updateFixed(editing.id, changes, accessToken);
    setEditing(null);
    await load();
  };

  const symbol = plan?.currency === 'USD' ? 'US$' : '$';

  return (
    <div className={uiStyles.page}>
      <div className={uiStyles.pageHeader}>
        <div>
          <h1 className={uiStyles.pageTitle}>Finanzas</h1>
          <p className={uiStyles.pageSubtitle}>Qué pagas con cada cobro</p>
        </div>
      </div>
      <FinanceTabs />

      {error && <p className={uiStyles.cardNote} role="alert">{error}</p>}
      {loadFailed && <LoadError onRetry={load} />}
      {!plan && !loadFailed && <Spinner />}

      {plan && (
        <>
          {plan.missing.length > 0 && (
            <div className={uiStyles.card}>
              <p className={uiStyles.cardLabel}>Para completar el plan</p>
              {plan.missing.map((text) => (
                <p key={text} className={uiStyles.cardNote}>{text}</p>
              ))}
            </div>
          )}
          {plan.canEdit && (
            <button type="button" className={uiStyles.modalWideButton} onClick={() => setAdding(true)}>
              + Nuevo pago recurrente
            </button>
          )}
          {plan.periods.map((period, index) => (
            <PeriodCard
              key={period.from}
              period={period}
              symbol={symbol}
              wallet={plan.walletBalance}
              open={index < 2}
              canEdit={plan.canEdit}
              busy={busy}
              onToggle={toggle}
              onSkip={skip}
              onEdit={openEditor}
              onCorrect={(item, amount) =>
                run(() => financeApi.correctScheduledPayment({ ...occurrence(item), amount }, accessToken))
              }
            />
          ))}
          <p className={uiStyles.cardNote}>
            Los montos futuros son una proyección. “Te queda” no incluye tus gastos diarios ni tu saldo de cartera.
          </p>
        </>
      )}

      {isAdding && <AddFixedExpenseModal currencySymbol={symbol} onClose={() => setAdding(false)} onCreate={create} />}
      {editing && (
        <AddFixedExpenseModal expense={editing} currencySymbol={symbol} onClose={() => setEditing(null)} onSave={update} />
      )}
    </div>
  );
}

interface PeriodCardProps {
  period: PaymentPeriod;
  symbol: string;
  wallet: number | null;
  open: boolean;
  canEdit: boolean;
  busy: boolean;
  onToggle: (item: PlannedPayment) => void;
  onSkip: (item: PlannedPayment) => void;
  onEdit: (item: PlannedPayment) => void;
  onCorrect: (item: PlannedPayment, amount: number) => void;
}

function PeriodCard({ period, symbol, wallet, open, canEdit, busy, onToggle, onSkip, onEdit, onCorrect }: PeriodCardProps) {
  const money = (value: number) => formatMoney(value, symbol);
  const inWallet = period.kind === 'current' ? walletAfterPending(wallet, period.pending) : null;

  const { open: pendingItems, settled } = splitSettled(period.items);

  const row = (item: PlannedPayment) => {
    const done = item.status === 'paid' || item.status === 'skipped';
    // An automatic charge that already happened would be charged again.
    const locked = item.mode === 'auto' && item.status === 'paid';
    return (
      <div key={`${item.id}-${item.date}`} className={styles.paymentRow} data-status={item.status}>
        {item.type === 'scheduled' && canEdit ? (
          <input
            type="checkbox"
            aria-label={`${item.name} del ${shortDate(item.date)} pagado`}
            checked={done}
            disabled={busy || locked}
            onChange={() => onToggle(item)}
          />
        ) : (
          <span />
        )}
        <div>
          {item.type === 'scheduled' && canEdit ? (
            <button
              type="button"
              className={styles.paymentName}
              aria-label={`Editar ${item.name}`}
              disabled={busy}
              onClick={() => onEdit(item)}
            >
              {item.name}
            </button>
          ) : (
            <span>{item.name}</span>
          )}
          <span className={uiStyles.cardNote}>
            {shortDate(item.date)}
            {item.status === 'overdue' && ' · Vencido'}
            {item.status === 'paid' && ' · Pagado'}
            {item.status === 'skipped' && ' · Omitido'}
            {item.mode === 'auto' && ' · Automático'}
            {item.type === 'credit_card' && ' · Tarjeta, se marca en Patrimonio'}
          </span>
        </div>
        {item.status === 'paid' && canEdit && item.mode !== 'auto' ? (
          // Tapping the amount corrects what was really paid.
          <input
            key={item.amount}
            className={styles.paymentAmountInput}
            type="number"
            step="0.01"
            defaultValue={item.amount}
            aria-label={`Monto pagado de ${item.name}`}
            disabled={busy}
            onBlur={(event) => {
              const amount = Number(event.target.value);
              if (amount > 0 && amount !== item.amount) onCorrect(item, amount);
            }}
          />
        ) : (
          <span className={styles.paymentAmount}>{money(item.amount)}</span>
        )}
        {!done && item.type === 'scheduled' && canEdit ? (
          <button type="button" className={styles.paymentSkip} disabled={busy} onClick={() => onSkip(item)}>
            Omitir
          </button>
        ) : (
          <span />
        )}
      </div>
    );
  };

  return (
    <details className={uiStyles.card} open={open}>
      <summary className={styles.periodSummary}>
        <strong>{periodTitle(period)}</strong>
        <span>Por pagar {money(period.pending)}</span>
      </summary>
      <dl className={styles.periodFigures}>
        {period.income !== null && (
          <div><dt>Ingreso esperado</dt><dd>{money(period.income)}</dd></div>
        )}
        <div><dt>Total de pagos</dt><dd>{money(period.total)}</dd></div>
        {period.left !== null && (
          <div><dt>Te queda</dt><dd data-negative={period.left < 0}>{money(period.left)}</dd></div>
        )}
        {inWallet !== null && (
          <div><dt>Cartera después de pagar</dt><dd data-negative={inWallet < 0}>{money(inWallet)}</dd></div>
        )}
      </dl>

      <p className={uiStyles.cardNote}>{periodRange(period)}</p>
      {period.items.length === 0 && <p className={uiStyles.cardNote}>Sin pagos en este período.</p>}
      {period.items.length > 0 && pendingItems.length === 0 && <p className={uiStyles.cardNote}>Nada pendiente en este período.</p>}
      {pendingItems.map(row)}
      {settled.length > 0 && (
        <details className={styles.settledPayments}>
          <summary>Ya pagados u omitidos ({settled.length})</summary>
          {settled.map(row)}
        </details>
      )}
    </details>
  );
}
