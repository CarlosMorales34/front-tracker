// Personal records: what a session beats and how records are described.
import type { CatalogExercise, CreateWorkoutExerciseInput, ExerciseRecords } from '../types/workout.types';
import { findLastPerformance } from './exercise-prefill';
import { formatDayLabel, parseDateOnly } from './workout-format';

// Same estimate as the API (Epley).
function estimateOneRepMax(weight: number, reps: number): number {
  return reps === 1 ? weight : Math.round(weight * (1 + reps / 30) * 10) / 10;
}

// The records this exercise block goes above. Matching one, or an exercise
// with no history, flags nothing.
export function beatenRecords(
  exercise: CreateWorkoutExerciseInput,
  records: ExerciseRecords[],
  catalog: CatalogExercise[],
): string[] {
  const record = findLastPerformance(records, exercise, catalog);
  if (!record) return [];
  const sets = exercise.reps
    .map((reps, index) => ({ reps, weight: (exercise.setWeights ? exercise.setWeights[index] : exercise.weight) ?? 0 }))
    .filter((set) => set.reps >= 1);
  const loaded = sets.filter((set) => set.weight > 0);
  const beaten: string[] = [];
  const { maxWeight, bestOneRepMax, bestBodyweightReps } = record;
  if (maxWeight && loaded.some((set) => set.weight > maxWeight.value)) beaten.push('peso máximo');
  if (!exercise.isBodyweight && bestOneRepMax && loaded.some((set) => estimateOneRepMax(set.weight, set.reps) > bestOneRepMax.value)) {
    beaten.push('1RM estimado');
  }
  if (exercise.isBodyweight && bestBodyweightReps && sets.some((set) => set.weight === 0 && set.reps > bestBodyweightReps.value)) {
    beaten.push('reps con peso corporal');
  }
  return beaten;
}

export function describeNewRecords(
  exercises: CreateWorkoutExerciseInput[],
  records: ExerciseRecords[],
  catalog: CatalogExercise[],
): string | null {
  const beaten = exercises.flatMap((exercise) => {
    const labels = beatenRecords(exercise, records, catalog);
    return labels.length > 0 ? [`${exercise.name} (${labels.join(', ')})`] : [];
  });
  return beaten.length > 0 ? `🏆 Nuevo récord: ${beaten.join('; ')}.` : null;
}

export function describeRecords(record: ExerciseRecords, currentYear = new Date().getFullYear()): string[] {
  const day = (iso: string) => {
    const year = parseDateOnly(iso).getFullYear();
    return year === currentYear ? formatDayLabel(iso) : `${formatDayLabel(iso)} ${year}`;
  };
  const { maxWeight, bestOneRepMax, bestBodyweightReps } = record;
  return [
    maxWeight && `Peso máximo: ${maxWeight.value} lbs (${day(maxWeight.date)})`,
    bestOneRepMax && `1RM estimado: ${bestOneRepMax.value} lbs (${bestOneRepMax.weight} × ${bestOneRepMax.reps}, ${day(bestOneRepMax.date)})`,
    bestBodyweightReps && `Reps con peso corporal: ${bestBodyweightReps.value} (${day(bestBodyweightReps.date)})`,
  ].filter((line): line is string => Boolean(line));
}
