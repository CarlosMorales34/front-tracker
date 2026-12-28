import { getWeekdayOfDateIso } from '../../../shared/lib/week';
import type { PersonalAnalyticsSummary } from '../types/analytics.types';

export type TimelineDay = PersonalAnalyticsSummary['timeline'][number];
export type MetricKey = 'sleep' | 'work' | 'activity' | 'training';
export type IntensityLevel = 0 | 1 | 2 | 3 | 4;

export interface Metric {
  key: MetricKey;
  label: string;
  // What the metric counts, spelled out above the calendar.
  title: string;
  unit: 'h' | 'min';
  missing: string;
  value: (day: TimelineDay) => number | null;
}

export const METRICS: Metric[] = [
  { key: 'sleep', label: 'Sueño', title: 'Sueño principal', unit: 'h', missing: 'Sin registro', value: (day) => day.sleepHours },
  { key: 'work', label: 'Trabajo', title: 'Trabajo', unit: 'h', missing: 'Sin registro', value: (day) => day.workHours },
  { key: 'activity', label: 'Actividades', title: 'Actividades (tiempo único)', unit: 'h', missing: 'Sin registro', value: (day) => day.activityHours },
  { key: 'training', label: 'Entreno', title: 'Entrenamiento', unit: 'min', missing: 'Sin duración registrada', value: (day) => day.workoutMinutes },
];

export function formatMetric(metric: Metric, value: number | null): string {
  if (value === null) return metric.missing;
  return metric.unit === 'h' ? `${value.toFixed(2)} h` : `${value} min`;
}

// Position in a Saturday-to-Friday week, from the 0=Sunday index.
const weekColumn = (weekday: number) => (weekday + 1) % 7;

export function saturdayFirst<T extends { weekday: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => weekColumn(a.weekday) - weekColumn(b.weekday));
}

// `days` are consecutive dates; the cells outside them stay null.
export function buildCalendarWeeks(days: TimelineDay[]): (TimelineDay | null)[][] {
  if (!days.length) return [];
  const leading = weekColumn(getWeekdayOfDateIso(days[0]!.date));
  const cells: (TimelineDay | null)[] = [...Array<null>(leading).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

// A workout saved without a duration is a record, not an empty date.
const lacksDuration = (metric: Metric, day: TimelineDay) =>
  metric.key === 'training' && day.workoutMinutes === null && (day.workoutSessions ?? 0) > 0;

export function describeDay(metric: Metric, day: TimelineDay): string {
  if (metric.key === 'training' && day.workoutSessions === null) return 'Sin registro';
  return formatMetric(metric, metric.value(day));
}

// What an empty cell means for this metric.
export function missingLabel(metric: Metric, days: TimelineDay[]): string {
  return metric.key === 'training' && days.some((day) => day.workoutSessions !== undefined) ? 'Sin registro' : metric.missing;
}

export function dayLevel(metric: Metric, day: TimelineDay, bounds: { min: number; max: number } | null): IntensityLevel | 'recorded' {
  return lacksDuration(metric, day) ? 'recorded' : intensityLevel(metric.value(day), bounds);
}

export function metricBounds(days: TimelineDay[], metric: Metric): { min: number; max: number } | null {
  const values = days.map(metric.value).filter((value): value is number => value !== null);
  return values.length ? { min: Math.min(...values), max: Math.max(...values) } : null;
}

// 0 means no record. Recorded values spread from 1 (lowest in the range) to 4
// (highest), so habits that vary little, such as sleep, stay readable.
export function intensityLevel(value: number | null, bounds: { min: number; max: number } | null): IntensityLevel {
  if (value === null || !bounds) return 0;
  if (bounds.max === bounds.min) return 4;
  const step = Math.floor(((value - bounds.min) / (bounds.max - bounds.min)) * 4);
  return (Math.min(3, Math.max(0, step)) + 1) as IntensityLevel;
}
