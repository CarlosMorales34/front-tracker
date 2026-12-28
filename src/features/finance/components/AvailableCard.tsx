'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { getTodayIso } from '../../../shared/lib/week';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { financeApi } from '../services/finance.api';
import { ExpectedIncome, FinanceOutlook, PendingIncome } from '../types/finance.types';
import { availableHeadline, formatMoney } from '../utils/outlook';
import { useSave } from './useSave';
import styles from './finance.module.css';

interface AvailableCardProps {
  // Changes when the page reloads its figures.
  refreshKey: unknown;
  onConfirmed: () => void;
}

const formatDate = (dateIso: string) =>
  new Date(`${dateIso}T00:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

export function AvailableCard({ refreshKey, onConfirmed }: AvailableCardProps) {
  const { accessToken } = useAuth();
  const [outlook, setOutlook] = useState<FinanceOutlook | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Confirmations sent and not to be sent again (in flight or queued offline).
  const [sent, setSent] = useState<string[]>([]);
  const inFlight = useRef(new Set<string>());
  const { notice, save } = useSave();
  const confirm = useConfirm();

  const load = useCallback(async () => {
    try {
      setOutlook(await financeApi.getOutlook(accessToken));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [accessToken]);

  useEffect(() => {
    if (accessToken) load();
  }, [accessToken, load, refreshKey]);

  const isSent = ({ seriesKey, date }: ExpectedIncome) => sent.includes(`${seriesKey}|${date}`);

  // One change per occurrence at a time, whichever button was tapped.
  const resolveIncome = async ({ seriesKey, date }: ExpectedIncome, action: () => Promise<unknown>, failure: string) => {
    const key = `${seriesKey}|${date}`;
    if (inFlight.current.has(key)) return;
    inFlight.current.add(key);
    setSent((keys) => [...keys, key]);
    setError(null);
    const release = () => {
      inFlight.current.delete(key);
      setSent((keys) => keys.filter((item) => item !== key));
    };
    try {
      // Queued offline: stays disabled, the server does not know it yet.
      if (await save(action)) return;
      release();
      onConfirmed();
    } catch (err) {
      release();
      setError(err instanceof Error ? err.message : failure);
    }
    load();
  };

  const confirmIncome = (income: PendingIncome) =>
    resolveIncome(
      income,
      () => financeApi.confirmExpectedIncome(income.seriesKey, income.date, accessToken),
      'No se pudo confirmar.',
    );

  const dismissIncome = async (income: ExpectedIncome, scope: 'occurrence' | 'series') => {
    const ok = await confirm({
      message:
        scope === 'series'
          ? `Dejarás de esperar "${income.name}". Si lo vuelves a registrar en Ingresos, se esperará de nuevo.`
          : `"${income.name}" del ${formatDate(income.date)} se marcará como no recibido. Los siguientes se siguen esperando.`,
      confirmLabel: scope === 'series' ? 'Ya no lo espero' : 'No llegó',
    });
    if (!ok) return;
    await resolveIncome(
      income,
      () => financeApi.dismissExpectedIncome(income.seriesKey, income.date, scope, accessToken),
      'No se pudo descartar.',
    );
  };

  if (!outlook) {
    if (!loadFailed) return null;
    return (
      <div className={uiStyles.card}>
        <p className={uiStyles.cardLabel}>Disponible</p>
        <p className={uiStyles.cardNote}>No se pudo cargar. </p>
        <button type="button" className={styles.linkButton} onClick={load}>
          Reintentar
        </button>
      </div>
    );
  }

  if (outlook.status === 'unavailable') {
    return (
      <div className={uiStyles.card}>
        <p className={uiStyles.cardLabel}>Disponible</p>
        <p className={uiStyles.cardNote}>Aún no está activado: falta actualizar la base de datos.</p>
      </div>
    );
  }

  const symbol = outlook.currency === 'USD' ? 'US$' : '$';
  const incomeSymbol = (currency: string | null) => (currency === 'USD' ? 'US$' : '$');
  const { available, perDay, daysUntilNextIncome: days, nextIncome, commitments, pendingIncome } = outlook;

  return (
    <div className={uiStyles.card}>
      <p className={uiStyles.cardLabel}>Disponible hasta tu próximo ingreso</p>
      <p className={uiStyles.bigStat}>{availableHeadline(available, symbol)}</p>

      {perDay !== null && days !== null && (
        <p className={uiStyles.cardNote}>
          {formatMoney(perDay, symbol)} por día · {days} {days === 1 ? 'día' : 'días'}
        </p>
      )}
      {outlook.missing.map((item) => (
        <p key={item} className={uiStyles.cardNote}>
          Falta: {item}
        </p>
      ))}
      {nextIncome && (
        <p className={uiStyles.cardNote}>
          Próximo ingreso: {nextIncome.name} {formatMoney(nextIncome.amount, incomeSymbol(nextIncome.currency))} ·{' '}
          {formatDate(nextIncome.date)}
          {/* A pending income already offers it in its own row. */}
          {!pendingIncome.some((income) => income.seriesKey === nextIncome.seriesKey) && (
            <>
              {' · '}
              <button
                type="button"
                className={styles.linkButton}
                disabled={isSent(nextIncome)}
                onClick={() => dismissIncome(nextIncome, 'series')}
              >
                Ya no lo espero
              </button>
            </>
          )}
        </p>
      )}

      {pendingIncome.map((income) => (
        <div key={`${income.seriesKey}|${income.date}`} className={styles.pendingIncome}>
          <span>
            Por confirmar: {income.name} {formatMoney(income.amount, incomeSymbol(income.currency))}
            <span className={styles.outlookRowDetail}>
              {formatDate(income.date)} · no está sumado a la cartera
              {income.laterPending > 0 && ` · ${income.laterPending} más después`}
            </span>
          </span>
          <div className={styles.linkGroup}>
            <button type="button" className={styles.linkButton} disabled={isSent(income)} onClick={() => confirmIncome(income)}>
              Ya lo recibí
            </button>
            {/* It cannot be missing before its date. */}
            {income.date <= getTodayIso() && (
              <button
                type="button"
                className={styles.linkButton}
                disabled={isSent(income)}
                onClick={() => dismissIncome(income, 'occurrence')}
              >
                No llegó
              </button>
            )}
            <button
              type="button"
              className={styles.linkButton}
              disabled={isSent(income)}
              onClick={() => dismissIncome(income, 'series')}
            >
              Ya no lo espero
            </button>
          </div>
        </div>
      ))}
      {notice && <p className={uiStyles.cardNote} role="status">{notice}</p>}
      {error && <p className={uiStyles.cardNote} style={{ color: 'var(--color-danger)' }} role="alert">{error}</p>}

      {outlook.walletBalance !== null && (
        <div className={styles.outlookRow}>
          <span>Cartera</span>
          <span>{formatMoney(outlook.walletBalance, symbol)}</span>
        </div>
      )}
      {commitments.map((commitment) => (
        <div key={`${commitment.type}|${commitment.id}|${commitment.date}`} className={styles.outlookRow}>
          <span>
            {commitment.name}
            <span className={styles.outlookRowDetail}>
              {commitment.type === 'credit_card' ? 'Pago de tarjeta' : 'Gasto programado'} · {formatDate(commitment.date)}
              {commitment.date < getTodayIso() && ' · Vencido'}
              {commitment.installmentsAmount !== undefined &&
                ` · incluye ${formatMoney(commitment.installmentsAmount, symbol)} a meses`}
            </span>
          </span>
          <span>-{formatMoney(commitment.amount, symbol)}</span>
        </div>
      ))}
      {nextIncome && commitments.length === 0 && (
        <p className={uiStyles.cardNote}>Sin pagos pendientes antes de tu próximo ingreso.</p>
      )}
    </div>
  );
}
