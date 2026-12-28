import type { ExpenseCategory } from '../types/expenses.types';

export const UNCATEGORIZED_NAME = 'Sin categoría';

const MONTH_LABELS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Suma en centavos enteros: 0.1 + 0.2 da 0.3, no 0.30000000000000004.
export function sumMoney(amounts: number[]): number {
  return amounts.reduce((cents, amount) => cents + Math.round(amount * 100), 0) / 100;
}

// Ancho de una barra respecto al valor más grande de la gráfica.
export function barPercent(value: number, max: number): number {
  return max > 0 && value > 0 ? Math.min(100, (value / max) * 100) : 0;
}

// month: "YYYY-MM".
export function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(Date.UTC(year!, monthNumber! - 1 + delta, 1)).toISOString().slice(0, 7);
}

export function formatMonthLabel(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return `${MONTH_LABELS[monthNumber! - 1]} ${year}`;
}

const fold = (value: string) => value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Mismas reglas que el servidor, para avisar antes de enviar (o de encolar sin red).
export function categoryNameError(name: string, categories: ExpenseCategory[], exceptId?: string): string | null {
  const folded = fold(name);
  if (!folded) return 'Escribe un nombre para la categoría.';
  if (folded === fold(UNCATEGORIZED_NAME)) return `"${UNCATEGORIZED_NAME}" es la categoría por defecto.`;
  if (categories.some((category) => category.id !== exceptId && fold(category.name) === folded)) {
    return 'Ya existe una categoría con ese nombre.';
  }
  return null;
}
