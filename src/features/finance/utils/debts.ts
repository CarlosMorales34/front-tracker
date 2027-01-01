import type { DebtInput, DebtPaymentInput } from '../types/debts.types';

export interface DebtForm {
  name: string;
  amount: string;
  annualRate: string;
  monthlyPayment: string;
}

export interface DebtPaymentForm {
  date: string;
  amount: string;
  interestAmount: string;
}

export type Parsed<T> = { input: T; problem?: undefined } | { input?: undefined; problem: string };

// Blank is "not captured", never zero.
const figure = (value: string) => (value.trim() === '' ? NaN : Number(value));
const optionalFigure = (value: string) => (value.trim() === '' ? null : Number(value));

export function parseDebtForm(form: DebtForm): Parsed<DebtInput> {
  const name = form.name.trim();
  const amount = figure(form.amount);
  const annualRate = optionalFigure(form.annualRate);
  const monthlyPayment = optionalFigure(form.monthlyPayment);

  if (!name) return { problem: 'Escribe un nombre para la deuda.' };
  if (!(amount >= 0)) return { problem: 'Indica el monto de la deuda.' };
  if (annualRate !== null && !(annualRate >= 0)) return { problem: 'La tasa anual no puede ser negativa.' };
  if (monthlyPayment !== null && !(monthlyPayment > 0)) return { problem: 'El pago mensual debe ser mayor a 0.' };
  return { input: { name, amount, annualRate, monthlyPayment } };
}

export function parseDebtPaymentForm(form: DebtPaymentForm): Parsed<DebtPaymentInput> {
  const amount = figure(form.amount);
  const interestAmount = optionalFigure(form.interestAmount) ?? 0;

  if (!form.date) return { problem: 'Indica la fecha del abono.' };
  if (!(amount > 0)) return { problem: 'El abono debe ser mayor a 0.' };
  if (!(interestAmount >= 0 && interestAmount <= amount)) return { problem: 'El interés debe estar entre 0 y el abono.' };
  return { input: { date: form.date, amount, interestAmount } };
}
