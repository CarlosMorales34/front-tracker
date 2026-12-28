import { apiFetch } from '../../../shared/lib/api-client';
import { getQueueLength } from '../../../shared/lib/offline/mutation-queue';
import { buildReminders, previousDay, type Reminder, type ReminderSources } from '../utils/reminders';

export interface ReminderModules {
  hasActivities: boolean;
  hasFinance: boolean;
}

// Always fresh: an old answer could remind of something already done. A source
// that cannot be read returns null and says nothing.
async function read<T>(path: string, accessToken: string): Promise<T | null> {
  try {
    return await apiFetch<T>(path, { headers: { Authorization: `Bearer ${accessToken}` } }, { offlineCache: false, timeoutMs: 8000 });
  } catch {
    return null;
  }
}

// Same rule as the streak: a day counts with an activity log or a routine time.
async function isScheduleMissing(accessToken: string, date: string): Promise<boolean> {
  const [routines, logs] = await Promise.all([
    read<{ times?: unknown[] }[]>(`/api/fixed-routines?date=${date}`, accessToken),
    read<unknown[]>(`/api/activity-logs?from=${date}&to=${date}`, accessToken),
  ]);
  if (!routines || !logs || logs.length > 0 || routines.some((routine) => (routine.times?.length ?? 0) > 0)) return false;
  if (routines.length > 0) return true;
  const activities = await read<unknown[]>('/api/activities', accessToken);
  return (activities?.length ?? 0) > 0;
}

export async function loadReminders(accessToken: string, modules: ReminderModules, today: string): Promise<Reminder[]> {
  // Until queued changes are sent, the server does not know the whole story.
  if (getQueueLength() > 0) return [];
  const yesterday = previousDay(today);
  const [cards, fixedExpenses, missing] = await Promise.all([
    modules.hasFinance ? read<NonNullable<ReminderSources['cards']>>('/api/credit-cards', accessToken) : null,
    modules.hasFinance ? read<NonNullable<ReminderSources['fixedExpenses']>>('/api/expenses/fixed', accessToken) : null,
    modules.hasActivities ? isScheduleMissing(accessToken, yesterday) : false,
  ]);
  return buildReminders({ today, cards, fixedExpenses, missingScheduleDate: missing ? yesterday : null });
}
