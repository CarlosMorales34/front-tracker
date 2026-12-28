import type { Reminder } from '../utils/reminders';

// Browser notifications while the app is open (there is no push server).
const ENABLED_KEY = 'vitalis:reminders:enabled:';
const SENT_KEY = 'vitalis:reminders:sent:';

export function areNotificationsEnabled(userId: string): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY + userId) === '1';
  } catch {
    return false;
  }
}

export function setNotificationsEnabled(userId: string, enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(ENABLED_KEY + userId, '1');
    else localStorage.removeItem(ENABLED_KEY + userId);
  } catch {
    // Storage unavailable: notifications stay off.
  }
}

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

async function showInBrowser(reminder: Reminder): Promise<void> {
  const options = { body: reminder.detail, tag: reminder.id, icon: '/icons/icon-192.png' };
  try {
    new Notification(reminder.title, options);
  } catch {
    // Some mobile browsers only allow it through the service worker.
    const registration = await navigator.serviceWorker?.getRegistration();
    await registration?.showNotification(reminder.title, options);
  }
}

// Each reminder is shown at most once a day. It is written down before showing,
// so another tab or a later check does not repeat it.
export async function deliverNotifications(
  userId: string,
  reminders: Reminder[],
  today: string,
  show: (reminder: Reminder) => Promise<void> = showInBrowser,
): Promise<void> {
  let fresh: Reminder[];
  try {
    const stored = JSON.parse(localStorage.getItem(SENT_KEY + userId) ?? 'null') as { day?: string; ids?: string[] } | null;
    const sent = stored?.day === today && Array.isArray(stored.ids) ? stored.ids : [];
    fresh = reminders.filter((reminder) => !sent.includes(reminder.id));
    if (fresh.length === 0) return;
    localStorage.setItem(SENT_KEY + userId, JSON.stringify({ day: today, ids: [...sent, ...fresh.map((r) => r.id)] }));
  } catch {
    return;
  }
  for (const reminder of fresh) await show(reminder).catch(() => {});
}
