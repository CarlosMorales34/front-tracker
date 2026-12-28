// Words and sums of the payment plan screen.
import type { ChargeMode, ExpenseFrequency, PaymentPeriod, PaymentPlan } from '../types/payment-plan.types';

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
  if (period.kind === 'current') return 'Antes del próximo cobro';
  if (period.kind === 'paycheck') return `Cobro del ${shortDate(period.from)}`;
  const month = new Date(`${period.from}T00:00:00`).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  return month.charAt(0).toUpperCase() + month.slice(1);
}

const unpaid = (period: PaymentPeriod) =>
  period.items.filter((item) => item.status === 'pending' || item.status === 'overdue');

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
