import type { MoneyAnalytics, MoneyMonth } from '../types/analytics.types';

export interface CategoryRow {
  key: string;
  name: string;
  current: number | null;
  previous: number | null;
}

// Written as in the Gastos screen, so both show the same figure.
export function formatMoney(value: number, currency: string): string {
  return `${currency === 'USD' ? 'US$' : '$'}${value.toLocaleString('es-MX')}`;
}

// Income minus expenses, only when both are recorded and in one currency.
export function monthBalance(month: MoneyMonth): number | null {
  if (!month.hasIncome || month.mixedCurrency || month.expense <= 0) return null;
  return Math.round((month.income - month.expense) * 100) / 100;
}

// Daily expenses by category, largest of this month first, then the scheduled
// ones (they have no category), so each month adds up to its total.
export function categoryRows({ month, previous }: MoneyAnalytics): CategoryRow[] {
  const rows = new Map<string, CategoryRow>();
  const add = (source: MoneyMonth, side: 'current' | 'previous') => {
    for (const category of source.categories) {
      const key = category.categoryId ?? 'none';
      const row = rows.get(key) ?? { key, name: category.name, current: null, previous: null };
      row[side] = category.total;
      rows.set(key, row);
    }
  };
  add(month, 'current');
  add(previous, 'previous');

  const sorted = Array.from(rows.values()).sort((a, b) => (b.current ?? 0) - (a.current ?? 0) || (b.previous ?? 0) - (a.previous ?? 0));
  if (month.scheduledTotal > 0 || previous.scheduledTotal > 0) {
    sorted.push({ key: 'scheduled', name: 'Gastos programados', current: month.scheduledTotal || null, previous: previous.scheduledTotal || null });
  }
  return sorted;
}
