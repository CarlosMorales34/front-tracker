'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { CaretLeftIcon, PlusIcon } from '../../../shared/components/icons/icons';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { LoadError } from '../../finance/components/LoadError';
import { useSave } from '../../finance/components/useSave';
import { financeApi } from '../../finance/services/finance.api';
import { expensesApi } from '../services/expenses.api';
import {
  DailyExpense,
  ExpenseCategory,
  ExpenseCategoryList,
  CreateFixedMonthlyExpenseInput,
  ExpenseConcept,
  ExpensesSummary,
  FixedMonthlyExpense,
  UpdateFixedExpenseInput,
} from '../types/expenses.types';
import { addDays, formatDayLabel, getTodayIso } from '../utils/day';
import { AddExpenseModal } from './AddExpenseModal';
import { AddFixedExpenseModal } from './AddFixedExpenseModal';
import { CategoriesModal } from './CategoriesModal';
import { DailyExpenseRow } from './DailyExpenseRow';
import { ExpenseCharts } from './ExpenseCharts';
import { FixedExpenseRow } from './FixedExpenseRow';
import styles from './expenses.module.css';

const NO_CATEGORIES: ExpenseCategoryList = { available: false, categories: [] };

export function ExpensesView() {
  const { accessToken } = useAuth();
  const confirm = useConfirm();
  const [dateIso, setDateIso] = useState(getTodayIso());
  const [currencySymbol, setCurrencySymbol] = useState('$');
  const [dailyExpenses, setDailyExpenses] = useState<DailyExpense[]>([]);
  const [fixedExpenses, setFixedExpenses] = useState<FixedMonthlyExpense[]>([]);
  const [summary, setSummary] = useState<ExpensesSummary | null>(null);
  const [walletBalance, setWalletBalance] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isDailyModalOpen, setDailyModalOpen] = useState(false);
  const [isFixedModalOpen, setFixedModalOpen] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [categoryList, setCategoryList] = useState<ExpenseCategoryList>(NO_CATEGORIES);
  const [concepts, setConcepts] = useState<ExpenseConcept[]>([]);
  const [isCategoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [chartMonth, setChartMonth] = useState(getTodayIso().slice(0, 7));
  const [chartsVersion, setChartsVersion] = useState(0);
  const { notice, save } = useSave();

  // A silent reload keeps the screen, and an open window with its focus.
  const load = useCallback(async (silent?: boolean) => {
    if (silent !== true) setIsLoading(true);
    setLoadError(false);
    try {
      const [daily, fixed, expensesSummary, categories] = await Promise.all([
        expensesApi.listDaily(dateIso, accessToken),
        expensesApi.listFixed(accessToken),
        expensesApi.getSummary(dateIso, accessToken),
        // Las categorías son opcionales: si fallan, la pantalla sigue sin ellas.
        expensesApi.listCategories(accessToken).catch(() => NO_CATEGORIES),
      ]);
      // Después del resumen a propósito: ese request cobra los gastos
      // programados vencidos y mueve la cartera.
      const financeSettings = await financeApi.getSettings(accessToken);
      setDailyExpenses(daily);
      setFixedExpenses(fixed);
      setSummary(expensesSummary);
      setCategoryList(categories);
      setCurrencySymbol(financeSettings.currency === 'USD' ? 'US$' : '$');
      setWalletBalance(financeSettings.walletBalance);
    } catch {
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, [dateIso, accessToken]);

  useEffect(() => {
    if (accessToken) load();
  }, [accessToken, load]);

  // Abre el modal de "nuevo gasto" cuando se llega acá desde el botón
  // central de acción rápida (ver QuickActionButton / quick-actions.ts),
  // que navega a /gastos?crear=gasto en vez de duplicar este estado local.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('crear') === 'gasto') {
      setDailyModalOpen(true);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const todayTotal = dailyExpenses.reduce((sum, item) => sum + item.amount, 0);

  // Loaded when the window opens, so the newest expense is already in the list.
  useEffect(() => {
    if (!isDailyModalOpen || !accessToken) return;
    expensesApi.listRecentConcepts(accessToken).then(setConcepts).catch(() => setConcepts([]));
  }, [isDailyModalOpen, accessToken, dailyExpenses.length]);

  const handleCreateDaily = async (name: string, amount: number, categoryId: string | null, keepOpen: boolean) => {
    const queued = await save(async () => {
      const created = await expensesApi.createDaily(name, amount, dateIso, accessToken, categoryId);
      setDailyExpenses((prev) => [...prev, created]);
    });
    if (!keepOpen) setDailyModalOpen(false);
    if (!queued) load(keepOpen);
  };

  const handleCreateFixed = async (input: CreateFixedMonthlyExpenseInput) => {
    const queued = await save(async () => {
      const created = await expensesApi.createFixed(input, accessToken);
      setFixedExpenses((prev) => [...prev, created]);
    });
    setFixedModalOpen(false);
    if (!queued) load();
  };

  const handleSaveFixed = async (id: string, changes: UpdateFixedExpenseInput) => {
    const queued = await save(() => expensesApi.updateFixed(id, changes, accessToken));
    setFixedExpenses((prev) => prev.map((item) => (item.id === id ? { ...item, ...changes } : item)));
    if (!queued) load();
  };

  const handleDeleteFixed = async (id: string) => {
    const item = fixedExpenses.find((e) => e.id === id);
    const ok = await confirm(`Estás a punto de borrar el gasto programado "${item?.name ?? ''}". ¿Estás seguro?`);
    if (!ok) return;
    const queued = await save(() => expensesApi.deleteFixed(id, accessToken));
    setFixedExpenses((prev) => prev.filter((item) => item.id !== id));
    if (!queued) load();
  };

  const handleDeleteDaily = async (id: string, name: string) => {
    const ok = await confirm(`Estás a punto de borrar el gasto "${name}". ¿Estás seguro?`);
    if (!ok) return;
    const queued = await save(() => expensesApi.deleteDaily(id, accessToken));
    setDailyExpenses((prev) => prev.filter((e) => e.id !== id));
    if (!queued) load();
  };

  const handleCategoryCommit = async (id: string, categoryId: string | null) => {
    await save(() => expensesApi.updateDaily(id, { categoryId }, accessToken));
    setDailyExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, categoryId } : e)));
    setChartsVersion((value) => value + 1);
  };

  // Sin load(): recargar desmontaría la ventana de categorías.
  const handleCategoriesChange = (categories: ExpenseCategory[]) => {
    const ids = new Set(categories.map((category) => category.id));
    setCategoryList({ available: true, categories });
    setDailyExpenses((prev) => prev.map((e) => (e.categoryId && !ids.has(e.categoryId) ? { ...e, categoryId: null } : e)));
    setChartsVersion((value) => value + 1);
  };

  if (loadError) {
    return (
      <div className={uiStyles.page}>
        <LoadError onRetry={() => void load()} />
      </div>
    );
  }

  if (isLoading || !summary) {
    return (
      <div className={uiStyles.page}>
        <p className={uiStyles.cardNote}>Cargando…</p>
      </div>
    );
  }

  return (
    <div className={uiStyles.page}>
      <div>
        <h1 className={uiStyles.pageTitle}>Gastos diarios</h1>
        <p className={uiStyles.pageSubtitle}>Alimenta el gasto semanal y mensual de Finanzas</p>
      </div>

      {notice && <p className={uiStyles.cardNote} role="status">{notice}</p>}

      <div className={uiStyles.metricGrid3} data-tour="gastos-summary">
        <div className={uiStyles.card}>
          <p className={uiStyles.cardLabel}>Cartera</p>
          <p className={uiStyles.midStat}>
            {currencySymbol}
            {walletBalance.toLocaleString('es-MX')}
          </p>
        </div>
        <div className={uiStyles.card}>
          <p className={uiStyles.cardLabel}>Ingresos del mes</p>
          <p className={uiStyles.midStat}>
            {currencySymbol}
            {summary.monthIncome.toLocaleString('es-MX')}
          </p>
        </div>
        <div className={uiStyles.card}>
          <p className={uiStyles.cardLabel}>Gastos del mes</p>
          <p className={uiStyles.midStat}>
            {currencySymbol}
            {summary.monthExpenseTotal.toLocaleString('es-MX')}
          </p>
        </div>
      </div>

      <div className={uiStyles.periodNav}>
        <button type="button" className={uiStyles.iconOnlyButton} onClick={() => setDateIso((d) => addDays(d, -1))} aria-label="Día anterior">
          <CaretLeftIcon />
        </button>
        <span className={uiStyles.periodNavLabel}>{formatDayLabel(dateIso)}</span>
        <button
          type="button"
          className={uiStyles.iconOnlyButton}
          onClick={() => setDateIso((d) => addDays(d, 1))}
          aria-label="Día siguiente"
          style={{ transform: 'scaleX(-1)' }}
        >
          <CaretLeftIcon />
        </button>
      </div>

      <div>
        <div className={uiStyles.sectionHeader}>
          <span className={uiStyles.sectionLabel}>
            Gastos de hoy · {currencySymbol}
            {todayTotal.toLocaleString('es-MX')}
          </span>
          <div className={styles.headerActions}>
            {categoryList.available && (
              <button type="button" className={styles.textButton} onClick={() => setCategoriesModalOpen(true)}>
                Categorías
              </button>
            )}
            <button
              type="button"
              className={uiStyles.iconOnlyButton}
              onClick={() => setDailyModalOpen(true)}
              aria-label="Nuevo gasto"
              data-tour="gastos-new-daily-button"
            >
              <PlusIcon />
            </button>
          </div>
        </div>
        {dailyExpenses.length === 0 ? (
          <p className={uiStyles.cardNote}>Sin gastos registrados hoy.</p>
        ) : (
          dailyExpenses.map((item) => (
            <DailyExpenseRow
              key={item.id}
              expense={item}
              categories={categoryList.categories}
              onNameCommit={async (name) => {
                await save(() => expensesApi.updateDaily(item.id, { name }, accessToken));
                setDailyExpenses((prev) => prev.map((e) => (e.id === item.id ? { ...e, name } : e)));
              }}
              onAmountCommit={async (amount) => {
                const queued = await save(() => expensesApi.updateDaily(item.id, { amount }, accessToken));
                setDailyExpenses((prev) => prev.map((e) => (e.id === item.id ? { ...e, amount } : e)));
                if (!queued) load();
              }}
              onCategoryCommit={(categoryId) => handleCategoryCommit(item.id, categoryId)}
              onDelete={() => handleDeleteDaily(item.id, item.name)}
            />
          ))
        )}
      </div>

      <div className={uiStyles.metricGrid2}>
        <div className={uiStyles.card}>
          <p className={uiStyles.cardLabel}>Total esta semana</p>
          <p className={uiStyles.midStat}>
            {currencySymbol}
            {summary.weekTotal.toLocaleString('es-MX')}
          </p>
        </div>
        <div className={uiStyles.card}>
          <p className={uiStyles.cardLabel}>Total este mes</p>
          <p className={uiStyles.midStat}>
            {currencySymbol}
            {summary.monthDailyTotal.toLocaleString('es-MX')}
          </p>
        </div>
      </div>

      <div>
        <div className={uiStyles.sectionHeader}>
          <div>
            <span className={uiStyles.sectionLabel}>
              Gastos programados del mes · {currencySymbol}
              {summary.fixedTotal.toLocaleString('es-MX')}
            </span>
            <p className={uiStyles.cardNote} style={{ marginTop: '0.2rem' }}>
              Seguros, coach, suscripciones — pagos fijos separados del gasto variable
            </p>
          </div>
          <button type="button" className={uiStyles.iconOnlyButton} onClick={() => setFixedModalOpen(true)} aria-label="Nuevo gasto programado">
            <PlusIcon />
          </button>
        </div>
        {fixedExpenses.map((item) => (
          <FixedExpenseRow
            key={item.id}
            expense={item}
            onSave={(changes) => handleSaveFixed(item.id, changes)}
            onDelete={() => handleDeleteFixed(item.id)}
          />
        ))}
      </div>

      <ExpenseCharts
        accessToken={accessToken}
        currencySymbol={currencySymbol}
        month={chartMonth}
        onMonthChange={setChartMonth}
        version={chartsVersion}
      />

      {isCategoriesModalOpen && (
        <CategoriesModal
          categories={categoryList.categories}
          accessToken={accessToken}
          onChange={handleCategoriesChange}
          onClose={() => setCategoriesModalOpen(false)}
        />
      )}
      {isDailyModalOpen && (
        <AddExpenseModal
          title="Nuevo gasto de hoy"
          currencySymbol={currencySymbol}
          categories={categoryList.categories}
          concepts={concepts}
          onClose={() => setDailyModalOpen(false)}
          onCreate={handleCreateDaily}
        />
      )}
      {isFixedModalOpen && (
        <AddFixedExpenseModal
          currencySymbol={currencySymbol}
          onClose={() => setFixedModalOpen(false)}
          onCreate={handleCreateFixed}
        />
      )}
    </div>
  );
}
