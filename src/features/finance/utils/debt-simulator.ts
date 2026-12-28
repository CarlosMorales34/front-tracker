// Pure estimate of paying off a debt with a fixed monthly payment. Everything is
// computed in integer cents, interest rounded each month.

const MAX_MONTHS = 1200;

export interface DebtInput {
  balance: number;
  // Percent per year, e.g. 45 for 45%.
  annualRate: number;
  monthlyPayment: number;
}

export type Payoff =
  | { status: 'paid'; months: number; totalInterest: number; totalPaid: number }
  // The payment does not exceed the interest: the debt never goes down.
  | { status: 'never'; firstInterest: number }
  | { status: 'too_long'; firstInterest: number };

export interface Comparison {
  base: Payoff;
  withExtra: Payoff | null;
  // null unless both get paid off.
  savedMonths: number | null;
  savedInterest: number | null;
}

// null = a figure is missing or makes no sense.
export function simulatePayoff({ balance, annualRate, monthlyPayment }: DebtInput): Payoff | null {
  const balanceCents = Math.round(balance * 100);
  const paymentCents = Math.round(monthlyPayment * 100);
  if (![balance, annualRate, monthlyPayment].every(Number.isFinite)) return null;
  if (balanceCents <= 0 || paymentCents <= 0 || annualRate < 0) return null;

  const interestOn = (cents: number) => Math.round((cents * annualRate) / 1200);
  const firstInterest = interestOn(balanceCents);
  if (paymentCents <= firstInterest) return { status: 'never', firstInterest: firstInterest / 100 };

  let owed = balanceCents;
  let interestTotal = 0;
  for (let months = 1; months <= MAX_MONTHS; months += 1) {
    const interest = interestOn(owed);
    interestTotal += interest;
    owed += interest;
    owed -= Math.min(owed, paymentCents);
    if (owed === 0) {
      return { status: 'paid', months, totalInterest: interestTotal / 100, totalPaid: (balanceCents + interestTotal) / 100 };
    }
  }
  return { status: 'too_long', firstInterest: firstInterest / 100 };
}

export function compareExtra(input: DebtInput, extra: number): Comparison | null {
  const base = simulatePayoff(input);
  if (!base) return null;
  const withExtra =
    Number.isFinite(extra) && extra > 0 ? simulatePayoff({ ...input, monthlyPayment: input.monthlyPayment + extra }) : null;
  const both = base.status === 'paid' && withExtra?.status === 'paid';
  return {
    base,
    withExtra,
    savedMonths: both ? base.months - withExtra.months : null,
    savedInterest: both ? (Math.round(base.totalInterest * 100) - Math.round(withExtra.totalInterest * 100)) / 100 : null,
  };
}

export function formatMonths(months: number): string {
  const unit = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const total = unit(months, 'mes', 'meses');
  if (months < 12) return total;
  const years = unit(Math.floor(months / 12), 'año', 'años');
  const rest = months % 12;
  return `${total} (${rest === 0 ? years : `${years} y ${unit(rest, 'mes', 'meses')}`})`;
}
