'use client';

import { useEffect } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { getTodayIso } from '../../../shared/lib/week';
import { areNotificationsEnabled, deliverNotifications, notificationsSupported } from '../services/notifications';
import { pendingReminders } from '../services/dismissed';
import { loadReminders, type ReminderModules } from '../services/reminders.api';

const CHECK_EVERY_MS = 30 * 60 * 1000;
// The shell is mounted again on every page: do not ask the server each time.
const MIN_GAP_MS = 10 * 60 * 1000;
let lastCheck = { userId: '', at: 0 };

export async function notifyDueReminders(accessToken: string, userId: string, modules: ReminderModules): Promise<void> {
  if (!notificationsSupported() || Notification.permission !== 'granted' || !areNotificationsEnabled(userId)) return;
  lastCheck = { userId, at: Date.now() };
  const today = getTodayIso();
  await deliverNotifications(userId, pendingReminders(userId, await loadReminders(accessToken, modules, today)), today);
}

export function ReminderNotifier() {
  const { user, accessToken, modules } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!userId || !accessToken || !modules) return;
    const check = () => void notifyDueReminders(accessToken, userId, modules);
    if (lastCheck.userId !== userId || Date.now() - lastCheck.at >= MIN_GAP_MS) check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [userId, accessToken, modules]);

  return null;
}
