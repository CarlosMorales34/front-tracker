'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { CaretDownIcon, CaretLeftIcon, WarningIcon } from '../../../shared/components/icons/icons';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { Spinner } from '../../../shared/components/ui/Spinner';
import { addWeeks, formatWeekRangeLabel, getCurrentWeekStartIso, getWeekNumberForYear } from '../../../shared/lib/week';
import { financeApi } from '../services/finance.api';
import { FinanceWeekSummary, MonthlyBudgetSummary, SavingsSummary } from '../types/finance.types';
import { getWeekNumberFromAnchor } from '../utils/week';
import { FinanceTabs } from './FinanceTabs';
import { AvailableCard } from './AvailableCard';
import { MonthlyBudgetCard, monthLabelFor } from './MonthlyBudgetCard';
import { LoadError } from './LoadError';
import { useSave } from './useSave';
import styles from './finance.module.css';

export function ResumenView() {
  const { accessToken } = useAuth();
  const [weekStartDate, setWeekStartDate] = useState(getCurrentWeekStartIso());
  const [summary, setSummary] = useState<FinanceWeekSummary | null>(null);
  const [lastYearSummary, setLastYearSummary] = useState<FinanceWeekSummary | null>(null);
  const [budget, setBudget] = useState<MonthlyBudgetSummary | null>(null);
  const [savings, setSavings] = useState<SavingsSummary | null>(null);
  const [anchorError, setAnchorError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const { notice, save } = useSave();

  const load = useCallback(async () => {
    const weekStartDateLocal = new Date(`${weekStartDate}T00:00:00`);
    const year = weekStartDateLocal.getFullYear();
    const month = weekStartDateLocal.getMonth() + 1;

    setLoadError(false);
    try {
      const [current, lastYear, budgetSummary, savingsSummary] = await Promise.all([
        financeApi.getWeekSummary(weekStartDate, accessToken),
        financeApi.getWeekSummary(addWeeks(weekStartDate, -52), accessToken),
        financeApi.getMonthlyBudget(year, month, accessToken),
        financeApi.getSavingsSummary(year, accessToken),
      ]);
      setSummary(current);
      setLastYearSummary(lastYear);
      setBudget(budgetSummary);
      setSavings(savingsSummary);
    } catch {
      setLoadError(true);
    }
  }, [weekStartDate, accessToken]);

  useEffect(() => {
    if (accessToken) load();
  }, [accessToken, load]);

  const handleCurrencyChange = async (currency: 'MXN' | 'USD') => {
    if (!(await save(() => financeApi.updateSettings({ currency }, accessToken)))) load();
  };

  const handleWeek1AnchorCommit = async (rawValue: string) => {
    setAnchorError(null);
    try {
      if (!(await save(() => financeApi.updateSettings({ week1AnchorDate: rawValue || null }, accessToken)))) load();
    } catch (err) {
      setAnchorError(err instanceof Error ? err.message : 'No se pudo guardar la fecha ancla.');
    }
  };

  const handleSaveBudget = async (amount: number) => {
    const weekStartDateLocal = new Date(`${weekStartDate}T00:00:00`);
    const queued = await save(() =>
      financeApi.updateMonthlyBudget(weekStartDateLocal.getFullYear(), weekStartDateLocal.getMonth() + 1, amount, accessToken),
    );
    if (!queued) load();
  };

  if (loadError) {
    return (
      <div className={uiStyles.page}>
        <FinanceTabs />
        <LoadError onRetry={load} />
      </div>
    );
  }

  if (!summary || !budget || !savings) {
    return (
      <div className={uiStyles.page}>
        <FinanceTabs />
        <Spinner />
      </div>
    );
  }

  const currencySymbol = summary.currency === 'mixed' ? '' : summary.currency === 'USD' ? 'US$' : '$';
  const isMixedCurrency = summary.currency === 'mixed';
  const weekStartDateLocal = new Date(`${weekStartDate}T00:00:00`);
  const weekNumber = summary.week1AnchorDate
    ? getWeekNumberFromAnchor(weekStartDate, summary.week1AnchorDate)
    : getWeekNumberForYear(weekStartDate, weekStartDateLocal.getFullYear());
  const currentYear = weekStartDateLocal.getFullYear();
  // Solo se compara contra el año anterior si esa semana tuvo actividad real
  // -- una semana sin ingresos ni gastos hace 52 semanas no es un balance de
  // $0 confiable para comparar, es "sin datos" (regla: nunca mostrar $0
  // cuando el estado real es "no calculable").
  const lastYearHasData = lastYearSummary !== null && (lastYearSummary.income.length > 0 || lastYearSummary.totalExpense > 0);
  const vsLastYear = lastYearHasData ? summary.balance - lastYearSummary!.balance : null;

  return (
    <div className={uiStyles.page}>
      <div className={uiStyles.pageHeader}>
        <div>
          <h1 className={uiStyles.pageTitle}>Finanzas</h1>
          <p className={uiStyles.pageSubtitle}>Flujo, presupuesto y posición</p>
        </div>
        <div className={uiStyles.selectWrap}>
          <select
            className={uiStyles.select}
            value={summary.currency === 'mixed' ? '' : summary.currency}
            onChange={(event) => handleCurrencyChange(event.target.value as 'MXN' | 'USD')}
          >
            <option value="MXN">MXN</option>
            <option value="USD">USD</option>
          </select>
          <CaretDownIcon className={uiStyles.selectCaret} />
        </div>
      </div>

      <FinanceTabs />

      {notice && <p className={uiStyles.cardNote} role="status">{notice}</p>}

      {/* Mounted once the summaries are in, so both do not charge expenses at once. */}
      <AvailableCard refreshKey={summary} onConfirmed={load} />

      <div className={styles.week1AnchorRow}>
        <span className={styles.week1AnchorLabel}>Semana 1 empieza</span>
        <input
          type="date"
          className={styles.week1AnchorInput}
          defaultValue={summary.week1AnchorDate ?? ''}
          onBlur={(event) => handleWeek1AnchorCommit(event.target.value)}
        />
      </div>
      {anchorError && <p className={uiStyles.cardNote} style={{ color: 'var(--color-danger)' }}>{anchorError}</p>}

      <div className={uiStyles.periodNav}>
        <button type="button" className={uiStyles.iconOnlyButton} onClick={() => setWeekStartDate((d) => addWeeks(d, -1))} aria-label="Semana anterior">
          <CaretLeftIcon />
        </button>
        <span className={uiStyles.periodNavLabel}>
          Sem {weekNumber} · {formatWeekRangeLabel(weekStartDate)}
        </span>
        <button
          type="button"
          className={uiStyles.iconOnlyButton}
          onClick={() => setWeekStartDate((d) => addWeeks(d, 1))}
          aria-label="Semana siguiente"
          style={{ transform: 'scaleX(-1)' }}
        >
          <CaretLeftIcon />
        </button>
      </div>

      {isMixedCurrency ? (
        <div className={uiStyles.card}>
          <p className={uiStyles.cardNote}>
            Esta semana tiene ingresos en más de una moneda -- el flujo semanal no se puede mostrar como una sola cifra confiable.
          </p>
        </div>
      ) : (
        <>
          {summary.balance < 0 && (
            <div className={uiStyles.alertBanner}>
              <WarningIcon />
              <span>
                El flujo semanal terminó {currencySymbol}
                {Math.abs(summary.balance).toLocaleString('es-MX')} por debajo de cero.
              </span>
            </div>
          )}

          <div className={uiStyles.card}>
            <p className={uiStyles.cardLabel}>Flujo de la semana</p>
            <p className={uiStyles.bigStat} style={{ color: summary.balance >= 0 ? 'var(--color-accent)' : 'var(--color-text)' }}>
              {summary.balance < 0 ? '-' : ''}
              {currencySymbol}
              {Math.abs(summary.balance).toLocaleString('es-MX')}
            </p>
            {vsLastYear !== null && (
              <p className={uiStyles.cardNote}>
                vs. {vsLastYear >= 0 ? '' : '-'}
                {currencySymbol}
                {Math.abs(vsLastYear).toLocaleString('es-MX')} en el mismo periodo de {currentYear - 1}
              </p>
            )}
            <div className={styles.flowRow}>
              <span>Ingresos {currencySymbol}{summary.totalIncome.toLocaleString('es-MX')}</span>
              <span>Gastos {currencySymbol}{summary.totalExpense.toLocaleString('es-MX')}</span>
            </div>
          </div>
        </>
      )}

      <MonthlyBudgetCard
        summary={budget}
        monthLabel={monthLabelFor(budget.year, budget.month)}
        currencySymbol={currencySymbol || '$'}
        onSave={handleSaveBudget}
      />

      <div className={uiStyles.card}>
        <div className={uiStyles.sectionHeader}>
          <span className={uiStyles.sectionLabel}>Acumulado anual</span>
          <span className={uiStyles.cardNote}>Hasta esta semana</span>
        </div>
        <div className={uiStyles.metricGrid2}>
          <div>
            <p className={uiStyles.cardLabel}>Ahorro neto {savings.year}</p>
            <p className={uiStyles.midStat}>
              {savings.accumulated < 0 ? '-' : ''}
              {currencySymbol || '$'}
              {Math.abs(savings.accumulated).toLocaleString('es-MX')}
            </p>
            <p className={uiStyles.cardNote} style={{ color: savings.thisMonth >= 0 ? 'var(--color-accent)' : undefined }}>
              {savings.thisMonth >= 0 ? '+' : '-'}
              {currencySymbol || '$'}
              {Math.abs(savings.thisMonth).toLocaleString('es-MX')} este mes
            </p>
          </div>
          {vsLastYear !== null && lastYearSummary!.balance !== 0 && (
            <div>
              <p className={uiStyles.cardLabel}>vs. mismo periodo</p>
              <p className={uiStyles.midStat}>
                {vsLastYear >= 0 ? '+' : ''}
                {Math.round((vsLastYear / Math.abs(lastYearSummary!.balance)) * 100)}%
              </p>
              <p className={uiStyles.cardNote}>comparación {currentYear - 1}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
