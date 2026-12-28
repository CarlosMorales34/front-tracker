export type ExpenseFrequency = 'once' | 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'every_2_months' | 'yearly';
export type ChargeMode = 'auto' | 'manual';

export interface PlannedPayment {
  type: 'scheduled' | 'credit_card';
  id: string;
  name: string;
  date: string;
  amount: number;
  status: 'pending' | 'overdue' | 'paid' | 'skipped';
  mode: ChargeMode | null;
}

export interface PaymentPeriod {
  kind: 'current' | 'paycheck' | 'month';
  from: string;
  to: string;
  income: number | null;
  incomeNames: string[];
  items: PlannedPayment[];
  total: number;
  pending: number;
  left: number | null;
}

export interface PaymentPlan {
  canEdit: boolean;
  currency: string | null;
  walletBalance: number | null;
  missing: string[];
  periods: PaymentPeriod[];
}
