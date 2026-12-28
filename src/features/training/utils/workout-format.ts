const MONTH_ABBR_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Parseo local explícito (no bare `new Date(iso)`) -- mismo patrón de fix de
// timezone usado en el resto de la app esta sesión.
export function parseDateOnly(iso: string): Date {
  return new Date(`${iso}T00:00:00`);
}

export function formatDayLabel(iso: string): string {
  const date = parseDateOnly(iso);
  return `${date.getDate()} ${MONTH_ABBR_ES[date.getMonth()]}`;
}

export function formatMMSS(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDurationLabel(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m} min ${String(s).padStart(2, '0')} s`;
}

// `weight` es peso ADICIONAL cuando isBodyweight=true (ej. dominadas
// lastradas) -- null/0 ahí se lee "Corporal" solo, no "0 lbs" (que sugeriría
// que no se registró nada). Cuando isBodyweight=false, `weight` es el peso
// absoluto de siempre.
// "100/110/120 lbs" when the sets differ, null when a single weight says it all.
export function perSetWeightsLabel(setWeights: (number | null)[] | undefined, isBodyweight: boolean): string | null {
  if (!setWeights || setWeights.every((value) => value === setWeights[0])) return null;
  return isBodyweight
    ? `Corporal +${setWeights.map((value) => value ?? 0).join('/')} lbs`
    : `${setWeights.map((value) => value ?? '–').join('/')} lbs`;
}

export function formatRepsLabel(weight: number | null, reps: number[], isBodyweight = false, setWeights?: (number | null)[]): string {
  const perSet = perSetWeightsLabel(setWeights, isBodyweight);
  const weightPart = perSet ? `${perSet} × ` : isBodyweight
    ? weight !== null && weight > 0
      ? `Corporal +${weight} lbs × `
      : 'Corporal × '
    : weight !== null
      ? `${weight} lbs × `
      : '';
  return `${weightPart}${reps.join('/')} reps`;
}
