import { apiFetch } from '../../../shared/lib/api-client';
import { DebtInput, DebtList, DebtPaymentInput } from '../types/debts.types';

function authHeaders(accessToken?: string | null): HeadersInit {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

// Debt control only: none of these move the wallet.
export const debtsApi = {
  list: (accessToken?: string | null): Promise<DebtList> =>
    apiFetch<DebtList>('/api/finance/debts', { headers: authHeaders(accessToken) }),

  create: (input: DebtInput, accessToken?: string | null): Promise<unknown> =>
    apiFetch('/api/finance/debts', { method: 'POST', body: JSON.stringify(input), headers: authHeaders(accessToken) }),

  update: (id: string, input: DebtInput, accessToken?: string | null): Promise<unknown> =>
    apiFetch(`/api/finance/debts/${id}`, { method: 'PATCH', body: JSON.stringify(input), headers: authHeaders(accessToken) }),

  delete: (id: string, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(`/api/finance/debts/${id}`, { method: 'DELETE', headers: authHeaders(accessToken) }),

  addPayment: (debtId: string, input: DebtPaymentInput, accessToken?: string | null): Promise<unknown> =>
    apiFetch(`/api/finance/debts/${debtId}/payments`, {
      method: 'POST',
      body: JSON.stringify(input),
      headers: authHeaders(accessToken),
    }),

  updatePayment: (id: string, input: DebtPaymentInput, accessToken?: string | null): Promise<unknown> =>
    apiFetch(`/api/finance/debts/payments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
      headers: authHeaders(accessToken),
    }),

  deletePayment: (id: string, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(`/api/finance/debts/payments/${id}`, { method: 'DELETE', headers: authHeaders(accessToken) }),
};
