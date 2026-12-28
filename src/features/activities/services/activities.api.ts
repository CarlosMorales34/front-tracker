import { apiFetch } from '../../../shared/lib/api-client';
import type { ActivityTimer } from '../utils/timer';
import type {
  Category,
  Activity,
  ActivityGoal,
  ActivityLog,
  ActivityTimeRange,
  DailyProductivity,
  FixedRoutine,
  RoutineType,
  RoutineTimeRange,
} from '../types/activities.types';
import { getTodayIso } from '../utils/date-range';

function authHeaders(accessToken?: string | null): HeadersInit {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

// The server only accepts times up to today, as the device knows it. The header
// travels with a change queued offline.
function dayHeaders(accessToken?: string | null): HeadersInit {
  return { ...authHeaders(accessToken), 'X-Local-Date': getTodayIso() };
}

interface CategoryDto {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
}

interface ActivityDto {
  id: string;
  categoryId: string;
  name: string;
  sortOrder: number;
  todayHours?: number | null;
  todayTimes?: ActivityTimeRange[];
}

interface RoutineDto {
  id: string;
  name: string;
  icon: string;
  type: RoutineType;
  linkedActivityId?: string | null;
  isSleep?: boolean;
  sortOrder: number;
  times?: RoutineTimeRange[];
}

const withHours = (dto: ActivityDto): Activity => ({
  ...dto,
  todayHours: dto.todayHours ?? null,
  todayTimes: dto.todayTimes ?? [],
  weekHours: [null, null, null, null, null, null, null],
});

const withTimes = (dto: RoutineDto): FixedRoutine => ({
  ...dto,
  linkedActivityId: dto.linkedActivityId ?? null,
  isSleep: dto.isSleep ?? false,
  times: dto.times ?? [],
});

export const activitiesApi = {
  listCategories: (accessToken?: string | null): Promise<Category[]> =>
    apiFetch<CategoryDto[]>('/api/activity-categories', { headers: authHeaders(accessToken) }),

  createCategory: (name: string, color: string, accessToken?: string | null): Promise<Category> =>
    apiFetch<CategoryDto>('/api/activity-categories', {
      method: 'POST',
      body: JSON.stringify({ name, color }),
      headers: authHeaders(accessToken),
    }),

  reorderCategories: (orderedIds: string[], accessToken?: string | null): Promise<void> =>
    apiFetch<void>('/api/activity-categories/reorder', {
      method: 'PATCH',
      body: JSON.stringify({ orderedIds }),
      headers: authHeaders(accessToken),
    }),

  listActivities: async (accessToken?: string | null, dateIso?: string): Promise<Activity[]> => {
    const query = dateIso ? `?date=${dateIso}` : '';
    const dtos = await apiFetch<ActivityDto[]>(`/api/activities${query}`, { headers: authHeaders(accessToken) });
    return dtos.map(withHours);
  },

  createActivity: async (categoryId: string, name: string, accessToken?: string | null): Promise<Activity> => {
    const dto = await apiFetch<ActivityDto>('/api/activities', {
      method: 'POST',
      body: JSON.stringify({ categoryId, name }),
      headers: authHeaders(accessToken),
    });
    return withHours(dto);
  },

  reorderActivities: (categoryId: string, orderedIds: string[], accessToken?: string | null): Promise<void> =>
    apiFetch<void>('/api/activities/reorder', {
      method: 'PATCH',
      body: JSON.stringify({ categoryId, orderedIds }),
      headers: authHeaders(accessToken),
    }),

  // available=false while the server cannot store goals yet.
  listGoals: (accessToken?: string | null): Promise<{ available: boolean; goals: ActivityGoal[] }> =>
    apiFetch<{ available: boolean; goals: ActivityGoal[] }>('/api/activities/goals', {
      headers: authHeaders(accessToken),
    }),

  // weeklyHours null removes the goal.
  putGoal: (
    activityId: string,
    weeklyHours: number | null,
    restDays: number[],
    accessToken?: string | null,
  ): Promise<void> =>
    apiFetch<void>(`/api/activities/${activityId}/goal`, {
      method: 'PUT',
      body: JSON.stringify({ weeklyHours, restDays }),
      headers: authHeaders(accessToken),
    }),

  listActivityLogs: (from: string, to: string, accessToken?: string | null): Promise<ActivityLog[]> =>
    apiFetch<ActivityLog[]>(`/api/activity-logs?from=${from}&to=${to}`, { headers: authHeaders(accessToken) }),

  // Reemplaza los turnos manuales de esa actividad para el día (los
  // reflejados de una rutina vinculada no se tocan acá). Devuelve el total
  // del día ya recalculado y el detalle completo (manuales + de rutina).
  // Never queued offline: the stopwatch on screen must be the one on the server.
  getTimer: (accessToken?: string | null): Promise<{ available: boolean; timer: ActivityTimer | null }> =>
    apiFetch('/api/activity-timer', { headers: authHeaders(accessToken) }, { offlineCache: false }),

  startTimer: (timer: ActivityTimer, accessToken?: string | null): Promise<ActivityTimer> =>
    apiFetch<ActivityTimer>(
      '/api/activity-timer',
      { method: 'POST', body: JSON.stringify(timer), headers: authHeaders(accessToken) },
      { queueOffline: false },
    ),

  stopTimer: (end: { date: string; time: string }, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(
      '/api/activity-timer/stop',
      { method: 'POST', body: JSON.stringify(end), headers: authHeaders(accessToken) },
      { queueOffline: false },
    ),

  cancelTimer: (accessToken?: string | null): Promise<void> =>
    apiFetch<void>('/api/activity-timer', { method: 'DELETE', headers: authHeaders(accessToken) }, { queueOffline: false }),

  putActivityLog: async (
    id: string,
    dateIso: string,
    times: { start: string; end: string }[],
    accessToken?: string | null,
  ): Promise<{ hours: number | null; times: ActivityTimeRange[] }> =>
    apiFetch<{ hours: number | null; times: ActivityTimeRange[] }>(`/api/activities/${id}/log`, {
      method: 'PUT',
      body: JSON.stringify({ date: dateIso, times }),
      headers: dayHeaders(accessToken),
    }),

  listRoutines: async (accessToken?: string | null, dateIso?: string): Promise<FixedRoutine[]> => {
    const query = dateIso ? `?date=${dateIso}` : '';
    const dtos = await apiFetch<RoutineDto[]>(`/api/fixed-routines${query}`, { headers: authHeaders(accessToken) });
    return dtos.map(withTimes);
  },

  createRoutine: async (
    name: string,
    type: RoutineType,
    accessToken?: string | null,
    icon = 'moon',
    linkedActivityId: string | null = null,
    isSleep = false,
  ): Promise<FixedRoutine> => {
    const dto = await apiFetch<RoutineDto>('/api/fixed-routines', {
      method: 'POST',
      body: JSON.stringify({ name, type, icon, linkedActivityId, isSleep }),
      headers: authHeaders(accessToken),
    });
    return withTimes(dto);
  },

  updateRoutine: async (
    id: string,
    changes: { name?: string; icon?: string; type?: RoutineType; linkedActivityId?: string | null; isSleep?: boolean },
    accessToken?: string | null,
  ): Promise<FixedRoutine> => {
    const dto = await apiFetch<RoutineDto>(`/api/fixed-routines/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
      headers: authHeaders(accessToken),
    });
    return withTimes(dto);
  },

  deleteRoutine: (id: string, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(`/api/fixed-routines/${id}`, { method: 'DELETE', headers: authHeaders(accessToken) }),

  getDailyProductivity: (dateIso: string, accessToken?: string | null): Promise<DailyProductivity> =>
    apiFetch<DailyProductivity>(`/api/activities/daily-productivity?date=${dateIso}`, {
      headers: authHeaders(accessToken),
    }),

  deleteCategory: (id: string, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(`/api/activity-categories/${id}`, { method: 'DELETE', headers: authHeaders(accessToken) }),

  deleteActivity: (id: string, accessToken?: string | null): Promise<void> =>
    apiFetch<void>(`/api/activities/${id}`, { method: 'DELETE', headers: authHeaders(accessToken) }),

  putRoutineLog: async (
    id: string,
    dateIso: string,
    times: RoutineTimeRange[],
    accessToken?: string | null,
  ): Promise<RoutineTimeRange[]> => {
    const result = await apiFetch<{ times: RoutineTimeRange[] }>(`/api/fixed-routines/${id}/log`, {
      method: 'PUT',
      body: JSON.stringify({ date: dateIso, times }),
      headers: dayHeaders(accessToken),
    });
    return result.times;
  },

  getDailyFeedback: async (dateIso: string, accessToken?: string | null): Promise<string> => {
    const result = await apiFetch<{ note: string }>(`/api/activities/feedback?date=${dateIso}`, {
      headers: authHeaders(accessToken),
    });
    return result.note;
  },

  putDailyFeedback: async (dateIso: string, note: string, accessToken?: string | null): Promise<string> => {
    const result = await apiFetch<{ note: string }>('/api/activities/feedback', {
      method: 'PUT',
      body: JSON.stringify({ date: dateIso, note }),
      headers: authHeaders(accessToken),
    });
    return result.note;
  },
};
