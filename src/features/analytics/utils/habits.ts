import type { PersonalAnalyticsSummary } from '../types/analytics.types';

type Day = PersonalAnalyticsSummary['timeline'][number];

export const MIN_GROUP_DATES = 7;

export interface HabitGroup {
  label: string;
  count: number;
  averageHours: number | null;
  missing: number;
}

export interface HabitComparison {
  id: 'sleep-training' | 'work-sleep' | 'activities-training';
  title: string;
  enough: boolean;
  groups: HabitGroup[];
}

const TRAINING_LABELS = ['Días de entrenamiento', 'Otros días'];

// `side` puts a date with a recorded value in the first or second group; null leaves it out.
function compare(
  days: Day[],
  id: HabitComparison['id'],
  title: string,
  labels: string[],
  value: (day: Day) => number | null | undefined,
  side: (day: Day) => 0 | 1 | null,
): HabitComparison {
  const values: number[][] = [[], []];
  for (const day of days) {
    const hours = value(day);
    const group = side(day);
    if (hours != null && group !== null) values[group]!.push(hours);
  }
  const enough = values.every((group) => group.length >= MIN_GROUP_DATES);
  return {
    id,
    title,
    enough,
    groups: values.map((group, index) => ({
      label: labels[index]!,
      count: group.length,
      averageHours: enough ? Math.round((group.reduce((sum, hours) => sum + hours, 0) / group.length) * 100) / 100 : null,
      missing: Math.max(0, MIN_GROUP_DATES - group.length),
    })),
  };
}

export function compareHabits(days: Day[]): HabitComparison[] {
  // An older API cannot tell a workout without duration from none.
  if (days.some((day) => day.workoutSessions === undefined || day.labeledHours === undefined)) return [];
  const training = (day: Day) => ((day.workoutSessions ?? 0) > 0 ? 0 : 1);

  return [
    compare(days, 'sleep-training', 'Sueño según si entrenaste', TRAINING_LABELS, (day) => day.sleepHours, training),
    compare(days, 'work-sleep', 'Trabajo según cuánto dormiste', ['Con 7 h de sueño o más', 'Con menos de 7 h'],
      (day) => day.workHours, (day) => (day.sleepHours === null ? null : day.sleepHours >= 7 ? 0 : 1)),
    compare(days, 'activities-training', 'Actividades según si entrenaste', TRAINING_LABELS, (day) => day.labeledHours, training),
  ];
}
