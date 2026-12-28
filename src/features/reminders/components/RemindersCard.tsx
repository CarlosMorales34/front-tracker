'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { getTodayIso } from '../../../shared/lib/week';
import { loadReminders } from '../services/reminders.api';
import type { Reminder } from '../utils/reminders';
import styles from './reminders.module.css';

// Shown only when there is something to say.
export function RemindersCard() {
  const { accessToken, modules } = useAuth();
  const [reminders, setReminders] = useState<Reminder[]>([]);

  useEffect(() => {
    if (!accessToken || !modules) return;
    let cancelled = false;
    loadReminders(accessToken, modules, getTodayIso()).then((result) => {
      if (!cancelled) setReminders(result);
    });
    return () => {
      cancelled = true;
    };
  }, [accessToken, modules]);

  if (reminders.length === 0) return null;

  return (
    <section className={styles.card} aria-label="Recordatorios">
      <p className={styles.label}>Recordatorios</p>
      <ul className={styles.list}>
        {reminders.map((reminder) => (
          <li key={reminder.id}>
            <Link href={reminder.href} className={styles.item}>
              <span className={styles.title}>{reminder.title}</span>
              <span className={styles.detail}>{reminder.detail}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
