'use client';

import { useCallback, useEffect, useState } from 'react';
import { CaretLeftIcon } from '../../../shared/components/icons/icons';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { expensesApi } from '../services/expenses.api';
import { barPercent, formatMonthLabel, shiftMonth } from '../utils/charts';
import styles from './expenses.module.css';

interface ExpenseChartsProps {
  accessToken?: string | null;
  currencySymbol: string;
  month: string; // YYYY-MM
  onMonthChange: (month: string) => void;
  // Cambia cuando cambia algo que las gráficas muestran sin recargar la pantalla.
  version: number;
}

// Descarta respuestas viejas al cambiar de mes; `retry` vuelve a pedir.
function useChartData<T>(fetcher: () => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; failed: boolean }>({ data: null, failed: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((previous) => ({ data: previous.data, failed: false }));
    fetcher().then(
      (data) => !cancelled && setState({ data, failed: false }),
      () => !cancelled && setState({ data: null, failed: true }),
    );
    return () => {
      cancelled = true;
    };
  }, [fetcher, attempt]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}

function ChartError({ onRetry }: { onRetry: () => void }) {
  return (
    <p className={uiStyles.cardNote} role="alert">
      No se pudo cargar la gráfica.{' '}
      <button type="button" className={uiStyles.modalCancelButton} onClick={onRetry}>
        Reintentar
      </button>
    </p>
  );
}

// El valor va siempre en texto; la barra es solo decorativa.
function Bar({ label, value, width, tone }: { label: string; value: string; width: number; tone?: string }) {
  return (
    <div className={styles.barRow}>
      <div className={styles.barHead}>
        <span className={styles.barLabel}>{label}</span>
        <span className={styles.barValue}>{value}</span>
      </div>
      <div className={styles.barTrack} aria-hidden="true">
        <div className={`${styles.barFill} ${tone ?? ''}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

export function ExpenseCharts({ accessToken, currencySymbol, month, onMonthChange, version }: ExpenseChartsProps) {
  const money = (value: number) => `${currencySymbol}${value.toLocaleString('es-MX')}`;

  // `version` no se usa dentro: está en las dependencias para volver a pedir.
  const spending = useChartData(
    useCallback(() => expensesApi.getSpendingByCategory(month, accessToken), [month, accessToken, version]),
  );
  const trend = useChartData(
    useCallback(() => expensesApi.getTrend(accessToken), [accessToken, version]),
  );

  const byCategory = spending.data?.month === month ? spending.data : null;
  const maxCategory = Math.max(0, ...(byCategory?.categories.map((item) => item.total) ?? []));
  const months = trend.data?.months ?? [];
  const maxFlow = Math.max(0, ...months.flatMap((item) => [item.income, item.expense]));

  return (
    <>
      <section className={uiStyles.card} aria-labelledby="gastos-por-categoria">
        <h2 id="gastos-por-categoria" className={uiStyles.cardLabel}>
          Gasto por categoría
        </h2>
        <div className={uiStyles.periodNav}>
          <button
            type="button"
            className={uiStyles.iconOnlyButton}
            onClick={() => onMonthChange(shiftMonth(month, -1))}
            aria-label="Mes anterior"
          >
            <CaretLeftIcon />
          </button>
          <span className={uiStyles.periodNavLabel} aria-live="polite">
            {formatMonthLabel(month)}
            {byCategory ? ` · ${money(byCategory.total)}` : ''}
          </span>
          <button
            type="button"
            className={uiStyles.iconOnlyButton}
            onClick={() => onMonthChange(shiftMonth(month, 1))}
            aria-label="Mes siguiente"
            style={{ transform: 'scaleX(-1)' }}
          >
            <CaretLeftIcon />
          </button>
        </div>
        {spending.failed ? (
          <ChartError onRetry={spending.retry} />
        ) : !byCategory ? (
          <p className={uiStyles.cardNote}>Cargando…</p>
        ) : byCategory.categories.length === 0 ? (
          <p className={uiStyles.cardNote}>Sin gastos diarios en {formatMonthLabel(month)}.</p>
        ) : (
          <ul className={styles.chartList}>
            {byCategory.categories.map((item) => (
              <li key={item.categoryId ?? 'none'}>
                <Bar
                  label={item.name}
                  value={`${money(item.total)} · ${Math.round(barPercent(item.total, byCategory.total))}%`}
                  width={barPercent(item.total, maxCategory)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={uiStyles.card} aria-labelledby="ingresos-vs-gastos">
        <h2 id="ingresos-vs-gastos" className={uiStyles.cardLabel}>
          Ingresos vs gastos por mes
        </h2>
        {trend.failed ? (
          <ChartError onRetry={trend.retry} />
        ) : !trend.data ? (
          <p className={uiStyles.cardNote}>Cargando…</p>
        ) : (
          <>
            <ul className={styles.chartList}>
              {months.map((item) => (
                <li key={item.month}>
                  <p className={styles.chartMonth}>{formatMonthLabel(item.month)}</p>
                  <Bar label="Ingresos" value={money(item.income)} width={barPercent(item.income, maxFlow)} />
                  <Bar
                    label="Gastos"
                    value={money(item.expense)}
                    width={barPercent(item.expense, maxFlow)}
                    tone={styles.barFillExpense}
                  />
                </li>
              ))}
            </ul>
            <p className={uiStyles.cardNote}>
              Gastos: diarios, programados e intereses de deuda. En meses pasados, solo los programados que se cobraron.
            </p>
          </>
        )}
      </section>
    </>
  );
}
