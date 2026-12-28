import { apiFetch } from '../../../shared/lib/api-client';
import type {
  CreateFixedMonthlyExpenseInput,
  UpdateFixedExpenseInput,
  ExpenseConcept,
  DailyExpense,
  ExpenseCategory,
  ExpenseCategoryList,
  ExpensesSummary,
  FixedMonthlyExpense,
  MonthlyTrend,
  SpendingByCategory,
} from '../types/expenses.types';

function authHeaders(accessToken?: string | null): HeadersInit {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

export const expensesApi = {
  listDaily: (date: string, accessToken?: string | null): Promise<DailyExpense[]> =>
    apiFetch<DailyExpense[]>(`/api/expenses/daily?date=${date}`, { headers: authHeaders(accessToken) }),

  listRecentConcepts: (accessToken?: string | null): Promise<ExpenseConcept[]> =>
    apiFetch<ExpenseConcept[]>('/api/expenses/daily/recent', { headers: authHeaders(accessToken) }),

  createDaily: (
    name: string,
    amount: number,
    expenseDate: string,
    accessToken?: string | null,
    categoryId?: string | null,
  ): Promise<DailyExpense> =>
    apiFetch<DailyExpense>('/api/expenses/daily', {
      method: 'POST',
      body: JSON.stringify({ name, amount, expenseDate, ...(categoryId ? { categoryId } : {}) }),
      headers: authHeaders(accessToken),
    }),

  updateDaily: (
    id: string,
    input: { name?: string; amount?: number; categoryId?: string | null },
    accessToken?: string | null
  ): Promise<DailyExpense> =>
    apiFetch<DailyExpense>(`/api/expenses/daily/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
      headers: authHeaders(accessToken),
    }),

  deleteDaily: (id: string, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(`/api/expenses/daily/${id}`, { method: 'DELETE', headers: authHeaders(accessToken) }),

  listFixed: (accessToken?: string | null): Promise<FixedMonthlyExpense[]> =>
    apiFetch<FixedMonthlyExpense[]>('/api/expenses/fixed', { headers: authHeaders(accessToken) }),

  createFixed: (input: CreateFixedMonthlyExpenseInput, accessToken?: string | null): Promise<FixedMonthlyExpense> =>
    apiFetch<FixedMonthlyExpense>('/api/expenses/fixed', {
      method: 'POST',
      body: JSON.stringify(input),
      headers: authHeaders(accessToken),
    }),

  updateFixed: (
    id: string,
    input: UpdateFixedExpenseInput,
    accessToken?: string | null
  ): Promise<FixedMonthlyExpense> =>
    apiFetch<FixedMonthlyExpense>(`/api/expenses/fixed/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
      headers: authHeaders(accessToken),
    }),

  deleteFixed: (id: string, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(`/api/expenses/fixed/${id}`, { method: 'DELETE', headers: authHeaders(accessToken) }),

  getSummary: (date: string, accessToken?: string | null): Promise<ExpensesSummary> =>
    apiFetch<ExpensesSummary>(`/api/expenses/summary?date=${date}`, { headers: authHeaders(accessToken) }),

  listCategories: (accessToken?: string | null): Promise<ExpenseCategoryList> =>
    apiFetch<ExpenseCategoryList>('/api/expenses/categories', { headers: authHeaders(accessToken) }),

  createCategory: (name: string, accessToken?: string | null): Promise<ExpenseCategory> =>
    apiFetch<ExpenseCategory>('/api/expenses/categories', {
      method: 'POST',
      body: JSON.stringify({ name }),
      headers: authHeaders(accessToken),
    }),

  renameCategory: (id: string, name: string, accessToken?: string | null): Promise<ExpenseCategory> =>
    apiFetch<ExpenseCategory>(`/api/expenses/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
      headers: authHeaders(accessToken),
    }),

  deleteCategory: (id: string, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(`/api/expenses/categories/${id}`, { method: 'DELETE', headers: authHeaders(accessToken) }),

  getSpendingByCategory: (month: string, accessToken?: string | null): Promise<SpendingByCategory> =>
    apiFetch<SpendingByCategory>(`/api/expenses/by-category?month=${month}`, { headers: authHeaders(accessToken) }),

  getTrend: (accessToken?: string | null): Promise<MonthlyTrend> =>
    apiFetch<MonthlyTrend>('/api/expenses/trend?months=6', { headers: authHeaders(accessToken) }),
};
