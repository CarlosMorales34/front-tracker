// Words and sums of the payment plan screen.
import type { FixedMonthlyExpense, UpdateFixedExpenseInput } from '../../expenses/types/expenses.types';
import type { ChargeMode, ExpenseFrequency, PaymentPeriod, PaymentPlan, PlannedPayment } from '../types/payment-plan.types';

export const FREQUENCY_LABELS: Record<ExpenseFrequency, string> = {
  once: 'Una sola vez',
  weekly: 'Cada semana',
  biweekly: 'Cada 14 días',
  semimonthly: 'Quincenal (15 y fin de mes)',
  monthly: 'Cada mes',
  every_2_months: 'Cada 2 meses',
  yearly: 'Cada año',
};

export const MODE_LABELS: Record<ChargeMode, string> = { manual: 'Lo marco yo', auto: 'Automático' };

export const scheduleLabel = (frequency: ExpenseFrequency = 'monthly', mode: ChargeMode = 'auto') =>
  `${FREQUENCY_LABELS[frequency]} · ${MODE_LABELS[mode]}`;

export const shortDate = (dateIso: string) =>
  new Date(`${dateIso}T00:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

export function periodTitle(period: Pick<PaymentPeriod, 'kind' | 'from'>): string {
  if (period.kind === 'current') return 'Pagos actuales';
  if (period.kind === 'paycheck') return `Cobro del ${shortDate(period.from)}`;
  const month = new Date(`${period.from}T00:00:00`).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  return month.charAt(0).toUpperCase() + month.slice(1);
}

export const periodRange = (period: Pick<PaymentPeriod, 'from' | 'to'>) =>
  `Del ${shortDate(period.from)} al ${shortDate(period.to)}`;

const isOpen = (item: Pick<PlannedPayment, 'status'>) => item.status === 'pending' || item.status === 'overdue';

// What is still to be paid apart from what was already paid or skipped.
export const splitSettled = <T extends Pick<PlannedPayment, 'status'>>(items: T[]) => ({
  open: items.filter(isOpen),
  settled: items.filter((item) => !isOpen(item)),
});

const unpaid = (period: PaymentPeriod) => splitSettled(period.items).open;

export function nextPayments(plan: Pick<PaymentPlan, 'periods'>) {
  const current = plan.periods.find((period) => period.kind === 'current');
  const next = plan.periods.find((period) => period.kind === 'paycheck') ?? current;
  if (!next) return null;
  return {
    title: periodTitle(next),
    count: unpaid(next).length,
    total: next.pending,
    overdue: current ? current.items.filter((item) => item.status === 'overdue').length : 0,
  };
}

export const walletAfterPending = (wallet: number | null, pending: number): number | null =>
  wallet === null ? null : (Math.round(wallet * 100) - Math.round(pending * 100)) / 100;

export interface ExpenseForm {
  name: string;
  amount: number;
  description: string;
  frequency: ExpenseFrequency;
  startDate: string | null;
  dayOfMonth: number | null;
  endDate: string | null;
  chargeMode: ChargeMode;
}

// What an edit has to send: only the fields that differ.
export function expenseChanges(expense: FixedMonthlyExpense, form: ExpenseForm): UpdateFixedExpenseInput {
  const changes: UpdateFixedExpenseInput = {};
  const name = form.name.trim();
  const description = form.description.trim() || null;
  const frequency = expense.frequency ?? 'monthly';

  if (name !== expense.name) changes.name = name;
  if (form.amount !== Number(expense.amount)) changes.amount = form.amount;
  if (description !== (expense.description ?? null)) changes.description = description;
  if (form.chargeMode !== (expense.chargeMode ?? 'auto')) changes.chargeMode = form.chargeMode;

  const repeatsDifferently = form.frequency !== frequency;
  if (repeatsDifferently) changes.frequency = form.frequency;

  // A monthly one moves by its day: its first date cannot move once something is paid.
  if (!repeatsDifferently && frequency === 'monthly') {
    if (form.dayOfMonth !== null && form.dayOfMonth !== expense.dayOfMonth) changes.dayOfMonth = form.dayOfMonth;
  } else if (form.startDate && (repeatsDifferently || form.startDate !== expense.startDate)) {
    changes.startDate = form.startDate;
  }

  const endDate = form.frequency === 'once' ? null : form.endDate;
  if (endDate !== (expense.endDate ?? null)) changes.endDate = endDate;
  return changes;
}

// Why the form cannot be saved yet, or null when it can.
export function expenseFormProblem(form: {
  name: string;
  amount: number;
  needsStartDate: boolean;
  startDate: string;
}): string | null {
  if (!form.name.trim()) return 'Escribe el concepto.';
  if (!(form.amount > 0)) return 'El monto debe ser mayor a 0.';
  if (form.needsStartDate && !form.startDate) return 'Indica la fecha del pago.';
  return null;
}
