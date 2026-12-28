import { apiFetch } from '../../../shared/lib/api-client';
import {
  CardInstallmentList,
  CreateCardInstallmentInput,
  CreateCreditCardInput,
  CreditCard,
  UpdateCreditCardInput,
} from '../types/finance.types';

function authHeaders(accessToken?: string | null): HeadersInit {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

export const creditCardsApi = {
  list: (accessToken?: string | null): Promise<CreditCard[]> =>
    apiFetch<CreditCard[]>('/api/credit-cards', { headers: authHeaders(accessToken) }),

  create: (input: CreateCreditCardInput, accessToken?: string | null): Promise<CreditCard> =>
    apiFetch<CreditCard>('/api/credit-cards', {
      method: 'POST',
      body: JSON.stringify(input),
      headers: authHeaders(accessToken),
    }),

  update: (id: string, input: UpdateCreditCardInput, accessToken?: string | null): Promise<CreditCard> =>
    apiFetch<CreditCard>(`/api/credit-cards/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
      headers: authHeaders(accessToken),
    }),

  delete: (id: string, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(`/api/credit-cards/${id}`, { method: 'DELETE', headers: authHeaders(accessToken) }),

  listInstallments: (accessToken?: string | null): Promise<CardInstallmentList> =>
    apiFetch<CardInstallmentList>('/api/credit-cards/installments', { headers: authHeaders(accessToken) }),

  createInstallment: (cardId: string, input: CreateCardInstallmentInput, accessToken?: string | null): Promise<unknown> =>
    apiFetch(`/api/credit-cards/${cardId}/installments`, {
      method: 'POST',
      body: JSON.stringify(input),
      headers: authHeaders(accessToken),
    }),

  // Safe to repeat: the server pays each installment number once.
  payInstallment: (
    purchaseId: string,
    number: number,
    adjustBalances: boolean,
    accessToken?: string | null,
  ): Promise<{ alreadyPaid: boolean }> =>
    apiFetch<{ alreadyPaid: boolean }>(`/api/credit-cards/installments/${purchaseId}/pay`, {
      method: 'POST',
      body: JSON.stringify({ number, adjustBalances }),
      headers: authHeaders(accessToken),
    }),

  deleteInstallment: (purchaseId: string, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(`/api/credit-cards/installments/${purchaseId}`, {
      method: 'DELETE',
      headers: authHeaders(accessToken),
    }),
};
