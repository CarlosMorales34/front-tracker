import type { FigureKey } from './changes';
import { type TimelineDay, buildCalendarWeeks } from './calendar';

export interface FigureSeries {
  // 'total' charts start at zero and fade partial weeks; 'level' charts
  // (averages and weight) spread between their lowest and highest week.
  kind: 'total' | 'level';
  points: { value: number | null; complete: boolean }[];
}

const sum = (values: number[]) => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;
const mean = (values: number[]) => sum([sum(values) / values.length]);
const last = (values: number[]) => values.at(-1)!;

// One point per Saturday-to-Friday week; a week without records has no value.
function weekly(days: TimelineDay[], value: (day: TimelineDay) => number | null | undefined, combine: (values: number[]) => number) {
  return buildCalendarWeeks(days).map((week) => {
    const values = week.flatMap((day) => {
      const found = day ? value(day) : null;
      return found === null || found === undefined ? [] : [found];
    });
    return { value: values.length ? combine(values) : null, complete: week.every(Boolean) };
  });
}

export function figureSeries(days: TimelineDay[]): Record<FigureKey, FigureSeries> {
  return {
    sleep: { kind: 'level', points: weekly(days, (day) => day.sleepHours, mean) },
    work: { kind: 'total', points: weekly(days, (day) => day.workHours, sum) },
    activities: { kind: 'total', points: weekly(days, (day) => day.labeledHours, sum) },
    training: { kind: 'total', points: weekly(days, (day) => (day.workoutSessions ? 1 : null), sum) },
    body: { kind: 'level', points: weekly(days, (day) => day.weightKg, last) },
  };
}
