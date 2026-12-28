// Supersets: joined exercises are done back to back and rest comes after the
// whole round. `linkedNext` joins a row with the one below it.
import type { DraftExercise } from './exercise-prefill';

export function toggleDone(row: DraftExercise, setIndex: number, done: boolean): DraftExercise {
  const next = Array.from({ length: Math.max(row.reps.length, setIndex + 1) }, (_, i) => row.done?.[i] ?? false);
  next[setIndex] = done;
  return { ...row, done: next };
}

function group(rows: DraftExercise[], index: number): DraftExercise[] {
  let start = index;
  while (start > 0 && rows[start - 1]!.linkedNext) start -= 1;
  let end = index;
  while (end < rows.length - 1 && rows[end]!.linkedNext) end += 1;
  return rows.slice(start, end + 1);
}

// Whether checking set `setIndex` of a row completes a round.
export function restDue(rows: DraftExercise[], rowId: number, setIndex: number): boolean {
  const index = rows.findIndex((row) => row.id === rowId);
  if (index < 0 || !rows[index]!.done?.[setIndex]) return false;
  return group(rows, index).every((row) => setIndex >= row.reps.length || row.done?.[setIndex] === true);
}

export function removeRow<T extends { id: number; linkedNext?: boolean }>(rows: T[], rowId: number): T[] {
  const index = rows.findIndex((row) => row.id === rowId);
  if (index < 0) return rows;
  return rows
    .map((row, i) => (i === index - 1 && row.linkedNext && !rows[index]!.linkedNext ? { ...row, linkedNext: false } : row))
    .filter((_, i) => i !== index);
}
