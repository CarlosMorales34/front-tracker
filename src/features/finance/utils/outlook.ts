export function formatMoney(value: number, currencySymbol: string): string {
  return `${value < 0 ? '-' : ''}${currencySymbol}${Math.abs(value).toLocaleString('es-MX')}`;
}

// A figure that cannot be computed is never shown as $0.
export function availableHeadline(available: number | null, currencySymbol: string): string {
  return available === null ? 'No calculable' : formatMoney(available, currencySymbol);
}
