'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import { getTodayIso } from '../../../shared/lib/week';
import { financeApi } from '../../finance/services/finance.api';
import { formatMoney } from '../../finance/utils/outlook';
import { shortDate } from '../../finance/utils/payment-plan';
import { dismissReminder, pendingReminders } from '../services/dismissed';
import { loadReminders } from '../services/reminders.api';
import type { Reminder } from '../utils/reminders';
import styles from './reminders.module.css';

// Shown only when there is something to say.
export function RemindersCard() {
  const { user, accessToken, modules } = useAuth();
  const userId = user?.id;
  const confirm = useConfirm();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId || !accessToken || !modules) return;
    let cancelled = false;
    loadReminders(accessToken, modules, getTodayIso()).then((result) => {
      if (!cancelled) setReminders(pendingReminders(userId, result));
    });
    return () => {
      cancelled = true;
    };
  }, [userId, accessToken, modules]);

  if (reminders.length === 0) return null;

  // A payment to mark is really paid; anything else is only taken off this card.
  const markDone = async (reminder: Reminder) => {
    setError(null);
    const { payment } = reminder;
    if (payment) {
      const amount = formatMoney(payment.amount, payment.currency === 'USD' ? 'US$' : '$');
      const ok = await confirm({
        title: '¿Ya lo pagaste?',
        message: `${reminder.title} del ${shortDate(payment.date)}. Quedará como pagado y se descontarán ${amount} de tu cartera.`,
        confirmLabel: 'Sí, ya lo pagué',
      });
      if (!ok) return;
      try {
        await financeApi.payScheduled({ expenseId: payment.expenseId, date: payment.date }, accessToken);
      } catch (failure) {
        setError(failure instanceof Error && failure.message ? failure.message : 'No se pudo marcar como pagado.');
        return;
      }
    } else if (userId) {
      dismissReminder(userId, reminder.id);
    }
    setReminders((current) => current.filter((item) => item.id !== reminder.id));
  };

  return (
    <section className={styles.card} aria-label="Recordatorios">
      <p className={styles.label}>Recordatorios</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <ul className={styles.list}>
        {reminders.map((reminder) => (
          <li key={reminder.id} className={styles.row}>
            <Link href={reminder.href} className={styles.item}>
              <span className={styles.title}>{reminder.title}</span>
              <span className={styles.detail}>{reminder.detail}</span>
            </Link>
            <button
              type="button"
              className={styles.done}
              aria-label={`Marcar como realizado: ${reminder.title}`}
              onClick={() => void markDone(reminder)}
            >
              Realizado
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
