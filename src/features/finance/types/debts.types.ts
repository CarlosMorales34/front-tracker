export interface DebtPaymentRecord {
  id: string;
  date: string;
  amount: number;
  interestAmount: number;
}

export interface Debt {
  id: string;
  name: string;
  amount: number;
  annualRate: number | null;
  monthlyPayment: number | null;
  // Everything paid, interest included.
  paid: number;
  remaining: number;
  // Newest first.
  records: DebtPaymentRecord[];
}

export interface DebtList {
  // False until the database has the debt tables.
  available: boolean;
  debts: Debt[];
  totalRemaining: number;
}

export interface DebtInput {
  name: string;
  amount: number;
  annualRate: number | null;
  monthlyPayment: number | null;
}

export interface DebtPaymentInput {
  date: string;
  amount: number;
  interestAmount: number;
}
