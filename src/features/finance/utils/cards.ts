// First date on or after `todayIso` that falls on day `day` of a month, clamped
// to the month's last day. Same rule as the server.
export function nextMonthlyDate(day: number, todayIso: string): string {
  let [year, month] = todayIso.split('-').map(Number) as [number, number];
  for (;;) {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const date = `${year}-${String(month).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
    if (date >= todayIso) return date;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

// Money is added in cents so the total has no floating point residue.
export function sumMoney(values: number[]): number {
  return values.reduce((cents, value) => cents + Math.round(value * 100), 0) / 100;
}
