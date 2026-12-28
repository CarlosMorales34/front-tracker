import { addDaysIso, getTodayIso } from '../../activities/utils/date-range';

export const RANGE_OPTIONS = [
  { key: '7d', label: '7 días', days: 7 },
  { key: '30d', label: '30 días', days: 30 },
  { key: '90d', label: '90 días', days: 90 },
] as const;

export type AnalyticsRange = (typeof RANGE_OPTIONS)[number]['key'];

// The last N days of the device's calendar, today included.
export function buildRange(range: AnalyticsRange, today?: Date): { from: string; to: string } {
  const to = today
    ? `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    : getTodayIso();
  const { days } = RANGE_OPTIONS.find((option) => option.key === range)!;
  return { from: addDaysIso(to, 1 - days), to };
}
