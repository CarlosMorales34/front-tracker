import { nextMonthlyDate } from '../../finance/utils/cards';

export type ReminderKind = 'card_cutoff' | 'card_due' | 'fixed_expense' | 'schedule';

export interface Reminder {
  // Includes the date it is about, so next month's one is a new reminder.
  id: string;
  kind: ReminderKind;
  title: string;
  detail: string;
  href: string;
}

export interface ReminderSources {
  today: string; // the user's local day, YYYY-MM-DD
  // null = could not be read: nothing is said about it.
  cards: { id: string; name: string; dueDay?: number | null; cutOffDay?: number | null; amountOwed: number }[] | null;
  fixedExpenses: { id: string; name: string; dayOfMonth?: number | null }[] | null;
  // The day known to have nothing logged, or null.
  missingScheduleDate: string | null;
}

export const REMINDER_WINDOW_DAYS = 3;
const DAY_MS = 86_400_000;

const toUtc = (dateIso: string) => Date.parse(`${dateIso}T00:00:00Z`);

export function previousDay(dateIso: string): string {
  return new Date(toUtc(dateIso) - DAY_MS).toISOString().slice(0, 10);
}

// The next date a monthly day falls on, only when it is close enough to remind.
function upcoming(day: number | null | undefined, today: string): { date: string; days: number } | null {
  if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 31) return null;
  const date = nextMonthlyDate(day, today);
  const days = Math.round((toUtc(date) - toUtc(today)) / DAY_MS);
  return days <= REMINDER_WINDOW_DAYS ? { date, days } : null;
}

const when = (days: number) => (days === 0 ? 'hoy' : days === 1 ? 'mañana' : `en ${days} días`);

export function buildReminders({ today, cards, fixedExpenses, missingScheduleDate }: ReminderSources): Reminder[] {
  const reminders: Reminder[] = [];
  for (const card of cards ?? []) {
    const cutOff = upcoming(card.cutOffDay, today);
    if (cutOff) {
      reminders.push({
        id: `card-cutoff:${card.id}:${cutOff.date}`,
        kind: 'card_cutoff',
        title: `Corte de tarjeta: ${card.name}`,
        detail: `Corta ${when(cutOff.days)}`,
        href: '/finanzas',
      });
    }
    // With nothing owed there is nothing to pay.
    const due = card.amountOwed > 0 ? upcoming(card.dueDay, today) : null;
    if (due) {
      reminders.push({
        id: `card-due:${card.id}:${due.date}`,
        kind: 'card_due',
        title: `Pago de tarjeta: ${card.name}`,
        detail: `Vence ${when(due.days)}`,
        href: '/finanzas',
      });
    }
  }
  for (const expense of fixedExpenses ?? []) {
    const charge = upcoming(expense.dayOfMonth, today);
    if (!charge) continue;
    reminders.push({
      id: `fixed:${expense.id}:${charge.date}`,
      kind: 'fixed_expense',
      title: `Gasto fijo: ${expense.name}`,
      // Today's charge may already be applied, so do not promise it is pending.
      detail: charge.days === 0 ? 'Cobro de hoy' : `Se cobra ${when(charge.days)}`,
      href: '/gastos',
    });
  }
  if (missingScheduleDate) {
    reminders.push({
      id: `schedule:${missingScheduleDate}`,
      kind: 'schedule',
      title: 'Ayer quedó sin horario',
      detail: 'Apúntalo para no perder tu racha',
      href: '/actividades',
    });
  }
  return reminders;
}
