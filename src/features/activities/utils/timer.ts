// Stopwatch rules. Times are the device clock, as in typed schedules.
export interface ActivityTimer {
  activityId: string;
  date: string;
  time: string;
}

const two = (value: number) => String(value).padStart(2, '0');

export function clockNow(now: Date = new Date()): { date: string; time: string } {
  return {
    date: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
    time: `${two(now.getHours())}:${two(now.getMinutes())}`,
  };
}

export function elapsedMinutes(timer: ActivityTimer, now: Date = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(`${timer.date}T${timer.time}:00`).getTime()) / 60000));
}

export function elapsedLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

// Past this the stopwatch was surely forgotten running.
export const needsEndTime = (minutes: number): boolean => minutes > 16 * 60;
