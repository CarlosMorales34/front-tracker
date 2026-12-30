import type { ChargeMode, ExpenseFrequency } from '../../finance/types/payment-plan.types';

export interface DailyExpense {
  id: string;
  name: string;
  amount: number;
  expenseDate: string; // YYYY-MM-DD
  // null = "Sin categoría". Falta en respuestas guardadas antes de las categorías.
  categoryId?: string | null;
}

export interface ExpenseCategory {
  id: string;
  name: string;
}

export interface ExpenseCategoryList {
  // false = el servidor todavía no tiene categorías (migración pendiente).
  available: boolean;
  categories: ExpenseCategory[];
}

export interface SpendingByCategory {
  month: string; // YYYY-MM
  total: number;
  categories: { categoryId: string | null; name: string; total: number }[];
}

export interface MonthlyTrend {
  months: { month: string; income: number; expense: number }[];
}

export interface CreateDailyExpenseInput {
  name: string;
  amount: number;
  expenseDate: string;
}

export interface FixedMonthlyExpense {
  id: string;
  name: string;
  amount: number;
  dayOfMonth: number | null;
  description: string | null;
  // Missing in responses cached before the payment planner.
  frequency?: ExpenseFrequency;
  startDate?: string | null;
  endDate?: string | null;
  chargeMode?: ChargeMode;
}

export interface CreateFixedMonthlyExpenseInput {
  name: string;
  amount: number;
  description?: string | null;
  frequency: ExpenseFrequency;
  startDate: string;
  endDate?: string | null;
  // Ends after this many payments, instead of on a date.
  occurrences?: number;
  chargeMode: ChargeMode;
}

export interface UpdateExpenseAmountInput {
  name?: string;
  amount?: number;
}

export interface UpdateFixedExpenseInput {
  name?: string;
  amount?: number;
  dayOfMonth?: number | null;
  description?: string | null;
  frequency?: ExpenseFrequency;
  startDate?: string | null;
  endDate?: string | null;
  chargeMode?: ChargeMode;
}

// Resumen agregado (mes actual) que arma el backend -- ingresos del mes
// viene de finance_entries (Finanzas), no se duplica el dato acá.
export interface ExpensesSummary {
  monthIncome: number;
  monthDailyTotal: number;
  fixedTotal: number;
  monthExpenseTotal: number;
  sobrante: number;
  weekTotal: number;
  currency: 'MXN' | 'USD';
}

export interface ExpenseConcept {
  name: string;
  amount: number;
  categoryId: string | null;
}
