import type { Reminder } from '../utils/reminders';

// Reminders marked as done on this device. The id carries the date it is about,
// so the next occurrence shows up again.
const DONE_KEY = 'vitalis:reminders:done:';
const KEEP = 200;

function read(userId: string): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(DONE_KEY + userId) ?? '[]') as unknown;
    return Array.isArray(stored) ? (stored as string[]) : [];
  } catch {
    return [];
  }
}

export function dismissReminder(userId: string, id: string): void {
  try {
    const ids = [...read(userId).filter((stored) => stored !== id), id].slice(-KEEP);
    localStorage.setItem(DONE_KEY + userId, JSON.stringify(ids));
  } catch {
    // Storage unavailable: it stays hidden only until the page is reloaded.
  }
}

export function pendingReminders(userId: string, reminders: Reminder[]): Reminder[] {
  const done = read(userId);
  return reminders.filter((reminder) => !done.includes(reminder.id));
}
