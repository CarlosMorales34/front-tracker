import { getWeekDayChips } from '../../activities/utils/date-range';
import { computeGoalProgress, describeGoalProgress, isRestDay } from '../../activities/utils/goals';
import type { PersonalAnalyticsSummary } from '../types/analytics.types';

export interface GoalRow {
  id: string;
  label: string;
  detail: string;
  // Null when there is nothing to draw: no record, or a goal without a scale.
  percent: number | null;
}

const round = (value: number) => Math.round(value * 100) / 100;

// The weekly pace and rest day rules are the ones of the activity goals.
export function buildGoalRows(summary: PersonalAnalyticsSummary): GoalRow[] {
  const { goals, body, range } = summary;
  if (!goals) return [];
  const weekDates = getWeekDayChips(goals.week.from).map((chip) => chip.dateIso);

  const rows: GoalRow[] = goals.activities.map((goal) => {
    const days = weekDates.map((dateIso) => ({ dateIso, hours: goal.days.find((day) => day.date === dateIso)?.hours ?? null }));
    if (!goal.days.length) {
      return { id: goal.activityId, label: goal.name, detail: `Sin registro esta semana · meta ${goal.weeklyHours} h`, percent: null };
    }
    const progress = computeGoalProgress(goal, days, range.to);
    return { id: goal.activityId, label: goal.name, detail: describeGoalProgress(progress, isRestDay(goal, range.to)), percent: progress.percent };
  });

  if (goals.training) {
    const { targetDays, restWeekdays, dates } = goals.training;
    let detail = `Sin entrenamientos registrados esta semana · meta ${targetDays} días`;
    let percent: number | null = null;
    if (dates.length) {
      const progress = computeGoalProgress(
        { activityId: 'training', weeklyHours: targetDays, restDays: restWeekdays },
        weekDates.map((dateIso) => ({ dateIso, hours: dates.includes(dateIso) ? 1 : null })),
        range.to,
      );
      const parts = [`${progress.done} / ${targetDays} días esta semana`];
      parts.push(progress.status === 'met' ? 'meta cumplida' : `faltan ${progress.remaining}`);
      if (progress.status === 'behind') parts.push(`vas ${progress.behindBy} atrás`);
      detail = parts.join(' · ');
      percent = progress.percent;
    }
    rows.push({ id: 'training', label: 'Entrenamiento', detail, percent });
  }

  if (body.targetWeightKg !== null) {
    const { currentWeightKg: current, targetWeightKg: target, goalType } = body;
    let detail = `Sin registro de peso · meta ${target} kg`;
    if (current !== null) {
      const missing = round(target - current);
      const met = missing === 0 || (goalType === 'lose' && missing > 0) || (goalType === 'gain' && missing < 0);
      detail = `${current} kg · meta ${target} kg · ${met ? 'meta cumplida' : `faltan ${Math.abs(missing)} kg`}`;
    }
    rows.push({ id: 'weight', label: 'Peso', detail, percent: null });
  }

  return rows;
}
