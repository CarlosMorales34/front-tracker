'use client';

import { useCallback, useEffect, useState } from 'react';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { debtsApi } from '../services/debts.api';
import { Debt, DebtList, DebtPaymentRecord } from '../types/debts.types';
import { formatMoney } from '../utils/outlook';
import { shortDate } from '../utils/payment-plan';
import { DebtModal } from './DebtModal';
import { DebtPaymentModal } from './DebtPaymentModal';
import { DebtSimulatorModal } from './DebtSimulatorModal';
import { useSave } from './useSave';
import styles from './finance.module.css';

type Open =
  | { kind: 'debt'; debt?: Debt }
  | { kind: 'payment'; debt: Debt; payment?: DebtPaymentRecord }
  | { kind: 'simulator'; debt: Debt }
  | null;

// Several named debts and their payments: a control, apart from the money
// figures of the rest of the page.
export function DebtsSection({ currencySymbol, accessToken }: { currencySymbol: string; accessToken: string | null }) {
  const confirm = useConfirm();
  const [list, setList] = useState<DebtList | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const { notice, save } = useSave();

  const load = useCallback(async () => {
    if (!accessToken) return;
    setFailed(false);
    try {
      setList(await debtsApi.list(accessToken));
    } catch {
      setFailed(true);
    }
  }, [accessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  // A rejected change stays in the form that is open.
  const apply = async (action: () => Promise<unknown>) => {
    const queued = await save(action);
    setOpen(null);
    if (!queued) await load();
  };

  const remove = async (message: string, action: () => Promise<unknown>) => {
    if (await confirm({ message, confirmLabel: 'Sí, eliminar' })) await apply(action);
  };

  const money = (value: number) => formatMoney(value, currencySymbol);

  return (
    <div>
      <div className={uiStyles.sectionHeader}>
        <span className={uiStyles.sectionLabel}>
          Deudas{list?.debts.length ? ` · por pagar ${money(list.totalRemaining)}` : ''}
        </span>
        {list?.available && (
          <button type="button" className={styles.linkButton} onClick={() => setOpen({ kind: 'debt' })}>
            Nueva deuda
          </button>
        )}
      </div>

      {notice && <p className={uiStyles.cardNote} role="status">{notice}</p>}
      {failed && (
        <p className={uiStyles.cardNote} role="alert">
          No se pudieron cargar tus deudas.{' '}
          <button type="button" className={styles.linkButton} onClick={() => void load()}>
            Reintentar
          </button>
        </p>
      )}
      {list && !list.available && (
        <p className={uiStyles.cardNote}>El control de deudas aún no está activado: falta actualizar la base de datos.</p>
      )}
      {list?.available && list.debts.length === 0 && <p className={uiStyles.cardNote}>Todavía no tienes deudas registradas.</p>}

      {list?.debts.map((debt) => (
        <div key={debt.id} className={`${uiStyles.card} ${styles.debtCard}`}>
          <div className={styles.assetRow}>
            <div>
              <p className={styles.assetName}>{debt.name}</p>
              <p className={uiStyles.cardNote}>
                Pagado {money(debt.paid)} de {money(debt.amount)}
              </p>
            </div>
            <span className={styles.assetAmount}>{debt.remaining > 0 ? money(debt.remaining) : 'Liquidada'}</span>
          </div>
          <div className={styles.linkGroup}>
            <button type="button" className={styles.linkButton} onClick={() => setOpen({ kind: 'payment', debt })}>
              Abonar
            </button>
            <button type="button" className={styles.linkButton} onClick={() => setOpen({ kind: 'debt', debt })}>
              Editar
            </button>
            {debt.remaining > 0 && (
              <button type="button" className={styles.linkButton} onClick={() => setOpen({ kind: 'simulator', debt })}>
                Simular pagos
              </button>
            )}
          </div>
          {debt.records.length > 0 && (
            <details className={styles.debtHistory}>
              <summary>Abonos ({debt.records.length})</summary>
              {debt.records.map((payment) => (
                <button
                  key={payment.id}
                  type="button"
                  className={styles.debtPayment}
                  aria-label={`Editar abono del ${shortDate(payment.date)}`}
                  onClick={() => setOpen({ kind: 'payment', debt, payment })}
                >
                  <span>
                    {shortDate(payment.date)} {payment.date.slice(0, 4)}
                  </span>
                  <span>
                    {money(payment.amount)}
                    {payment.interestAmount > 0 && ` (interés ${money(payment.interestAmount)})`}
                  </span>
                </button>
              ))}
            </details>
          )}
        </div>
      ))}

      <p className={uiStyles.cardNote}>Solo es un control: no mueve tu cartera, tus gastos ni tu patrimonio.</p>

      {open?.kind === 'debt' && (
        <DebtModal
          currencySymbol={currencySymbol}
          debt={open.debt}
          onClose={() => setOpen(null)}
          onSave={(input) =>
            apply(() => (open.debt ? debtsApi.update(open.debt.id, input, accessToken) : debtsApi.create(input, accessToken)))
          }
          onDelete={
            open.debt &&
            (() => remove(`Se borrará la deuda "${open.debt!.name}" y sus abonos.`, () => debtsApi.delete(open.debt!.id, accessToken)))
          }
        />
      )}
      {open?.kind === 'payment' && (
        <DebtPaymentModal
          currencySymbol={currencySymbol}
          debtName={open.debt.name}
          payment={open.payment}
          onClose={() => setOpen(null)}
          onSave={(input) =>
            apply(() =>
              open.payment
                ? debtsApi.updatePayment(open.payment.id, input, accessToken)
                : debtsApi.addPayment(open.debt.id, input, accessToken),
            )
          }
          onDelete={
            open.payment &&
            (() =>
              remove(`Se borrará el abono de ${money(open.payment!.amount)} del ${shortDate(open.payment!.date)}.`, () =>
                debtsApi.deletePayment(open.payment!.id, accessToken),
              ))
          }
        />
      )}
      {open?.kind === 'simulator' && (
        <DebtSimulatorModal
          currencySymbol={currencySymbol}
          initialBalance={open.debt.remaining}
          initialRate={open.debt.annualRate}
          initialPayment={open.debt.monthlyPayment}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
