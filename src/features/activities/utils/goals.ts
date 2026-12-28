import type { ActivityGoal } from '../types/activities.types';

export interface GoalProgress {
  done: number;
  target: number;
  percent: number;
  remaining: number;
  // Hours short of the pace for the active days already over.
  behindBy: number;
  isPastWeek: boolean;
  status: 'met' | 'on-track' | 'behind' | 'missed';
}

const round = (value: number) => Math.round(value * 100) / 100;

export function isRestDay(goal: ActivityGoal, dateIso: string): boolean {
  return goal.restDays.includes(new Date(`${dateIso}T00:00:00`).getDay());
}

// `days` are the seven days of one week. Rest days never count against the
// pace, while hours logged on them still count towards the goal.
export function computeGoalProgress(
  goal: ActivityGoal,
  days: { dateIso: string; hours: number | null }[],
  todayIso: string,
): GoalProgress {
  const done = round(days.reduce((sum, day) => sum + (day.hours ?? 0), 0));
  const target = goal.weeklyHours;
  const activeDays = days.filter((day) => !isRestDay(goal, day.dateIso));
  const elapsed = activeDays.filter((day) => day.dateIso < todayIso).length;
  const isPastWeek = days.every((day) => day.dateIso < todayIso);
  const behindBy = isPastWeek || activeDays.length === 0 ? 0 : round(Math.max(0, (target * elapsed) / activeDays.length - done));
  const status = done >= target ? 'met' : isPastWeek ? 'missed' : behindBy > 0 ? 'behind' : 'on-track';
  return {
    done,
    target,
    percent: Math.min(100, Math.round((done / target) * 100)),
    remaining: round(Math.max(0, target - done)),
    behindBy: status === 'met' ? 0 : behindBy,
    isPastWeek,
    status,
  };
}

export function describeGoalProgress(progress: GoalProgress, isRestToday: boolean): string {
  const parts = [`${progress.done} / ${progress.target} h ${progress.isPastWeek ? 'esa' : 'esta'} semana`];
  if (progress.status === 'met') parts.push('meta cumplida');
  else if (!progress.isPastWeek) parts.push(`faltan ${progress.remaining} h`);
  if (progress.status === 'behind') parts.push(`vas ${progress.behindBy} h atrás`);
  if (isRestToday) parts.push('Día de descanso');
  return parts.join(' · ');
}
