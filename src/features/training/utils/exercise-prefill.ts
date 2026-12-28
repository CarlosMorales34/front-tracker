// Pure rules behind the workout form: which values an exercise row shows, and
// which of them the user owns.
import type {
  CatalogExercise,
  CreateWorkoutExerciseInput,
  LastExercisePerformance,
  Workout,
  WorkoutRoutine,
} from '../types/workout.types';
import { exerciseKey } from './training-schedule';
import { formatDayLabel, perSetWeightsLabel } from './workout-format';

export interface DraftExercise {
  exerciseId?: string | null;
  id: number;
  name: string;
  // Weight of every set, or of the first one when `setWeights` is present.
  weight: string;
  // One entry per set, only when the sets differ.
  setWeights?: string[];
  isBodyweight: boolean;
  sets: string;
  reps: string[];
  // Fields the user entered ('weight', 'isBodyweight', 'sets', 'rep0', ...);
  // prefill never replaces them. 'w0', 'w1'... are sets whose weight was typed.
  typed?: string[];
  // Loaded from a saved workout or a restored draft: never prefilled.
  fixed?: boolean;
  // Live session only: sets already done. Never sent to the API.
  done?: boolean[];
  // Superset with the next row.
  linkedNext?: boolean;
}

type ExerciseRef = { exerciseId?: string | null; name: string };
type PrefillValues = { weight: string; setWeights?: string[]; isBodyweight: boolean; reps: string[] };

const toText = (value: number | null) => (value === null ? '' : String(value));

function setWeight(source: Pick<DraftExercise, 'weight' | 'setWeights'>, index: number): string {
  // A set added later repeats the last one.
  return source.setWeights?.[index] ?? source.setWeights?.[source.setWeights.length - 1] ?? source.weight;
}

export function shownSetWeights(row: DraftExercise): string[] {
  return row.reps.map((_, index) => setWeight(row, index));
}

// Keeps `setWeights` only while the sets differ.
function withWeights(row: DraftExercise, weights: string[]): DraftExercise {
  const { setWeights: _previous, ...rest } = row;
  const first = weights[0] ?? row.weight;
  return weights.every((weight) => weight === first)
    ? { ...rest, weight: first }
    : { ...rest, weight: first, setWeights: weights };
}

export function rowsFromRoutine(routine: WorkoutRoutine): DraftExercise[] {
  return routine.exercises.map((ex, index) => ({
    id: index,
    name: ex.name,
    exerciseId: ex.exerciseId,
    weight: ex.suggestedWeight === null ? '' : String(ex.suggestedWeight),
    isBodyweight: ex.isBodyweight,
    sets: String(ex.targetSets),
    reps: Array.from({ length: ex.targetSets }, () => String(ex.targetReps)),
    ...(ex.supersetWithNext ? { linkedNext: true } : {}),
  }));
}

export function rowsFromWorkout(workout: Pick<Workout, 'exercises'>): DraftExercise[] {
  return workout.exercises.map((ex, index) => {
    const row: DraftExercise = {
      id: index,
      name: ex.name,
      exerciseId: ex.exerciseId,
      weight: toText(ex.weight),
      isBodyweight: ex.isBodyweight,
      sets: String(ex.sets),
      reps: ex.reps.map((rep) => String(rep)),
      fixed: true,
    };
    return ex.setWeights ? withWeights(row, ex.setWeights.map(toText)) : row;
  });
}

export function restoredRow(row: DraftExercise): DraftExercise {
  return row.name || row.weight || row.setWeights?.some(Boolean) || row.reps.some(Boolean) ? { ...row, fixed: true } : row;
}

function resolveExerciseId(exercise: ExerciseRef, catalog: CatalogExercise[]): string | undefined {
  const { exerciseId } = exercise;
  if (exerciseId && catalog.some((entry) => entry.id === exerciseId)) return exerciseId;
  // No id, or one that a merge removed: the name or an alias still finds it.
  const key = exerciseKey(exercise.name);
  const byName = key
    ? catalog.find((entry) => exerciseKey(entry.name) === key || entry.aliases.some((alias) => exerciseKey(alias) === key))
    : undefined;
  return byName?.id ?? exerciseId ?? undefined;
}

function isSameExercise(left: ExerciseRef, right: ExerciseRef, catalog: CatalogExercise[]): boolean {
  const leftId = resolveExerciseId(left, catalog);
  const rightId = resolveExerciseId(right, catalog);
  if (leftId && rightId) return leftId === rightId;
  return exerciseKey(left.name) === exerciseKey(right.name);
}

export function findLastPerformance<T extends ExerciseRef>(
  history: T[],
  exercise: ExerciseRef,
  catalog: CatalogExercise[],
): T | undefined {
  const key = exerciseKey(exercise.name);
  const id = resolveExerciseId(exercise, catalog);
  return (id ? history.find((entry) => entry.exerciseId === id) : undefined)
    ?? (key ? history.find((entry) => exerciseKey(entry.name) === key) : undefined);
}

export function routineTemplate(
  routines: WorkoutRoutine[],
  exercise: { id?: string; name: string },
  catalog: CatalogExercise[],
): DraftExercise | undefined {
  const ref = { exerciseId: exercise.id, name: exercise.name };
  return routines.flatMap(rowsFromRoutine).find((row) => isSameExercise(row, ref, catalog));
}

// Overlays prefill values on every field the user has not entered.
function fill(row: DraftExercise, values: PrefillValues): DraftExercise {
  const typed = new Set(row.typed);
  const lastTyped = Math.max(-1, ...[...typed].filter((field) => /^(rep|w)\d+$/.test(field)).map((field) => Number(field.replace(/\D/g, ''))));
  const count = typed.has('sets') ? row.reps.length : Math.max(values.reps.length, lastTyped + 1);
  const load = typed.has('weight') ? row : values;
  const next = {
    ...row,
    weight: load.weight,
    // A typed weight must not end up hidden behind the bodyweight toggle.
    isBodyweight: typed.has('isBodyweight') || typed.has('weight') ? row.isBodyweight : values.isBodyweight,
    sets: typed.has('sets') ? row.sets : String(count),
    reps: Array.from({ length: count }, (_, i) => (typed.has(`rep${i}`) ? row.reps[i] : values.reps[i]) ?? ''),
  };
  return withWeights(next, next.reps.map((_, i) => setWeight(load, i)));
}

export function applyLastPerformance(row: DraftExercise, last: LastExercisePerformance | undefined): DraftExercise {
  if (!last || row.fixed) return row;
  return fill(row, {
    weight: toText(last.weight),
    setWeights: last.setWeights?.map(toText),
    isBodyweight: last.isBodyweight,
    // Zero is how a blank rep was stored.
    reps: last.reps.map((rep) => (rep ? String(rep) : '')),
  });
}

// The user picked an exercise in this row (or the picker canonicalized its name).
export function changeExercise(
  row: DraftExercise,
  exercise: { id?: string; name: string },
  catalog: CatalogExercise[],
  template?: DraftExercise,
): DraftExercise {
  const next = { ...row, name: exercise.name, exerciseId: exercise.id };
  if (row.fixed || (row.name && isSameExercise(row, { exerciseId: exercise.id, name: exercise.name }, catalog))) return next;
  if (!row.name) return template ? fill(next, template) : next;
  // A real switch: bodyweight belongs to the previous exercise, and a field
  // the user left empty is not a value worth keeping.
  const switched = { ...next, typed: (row.typed ?? []).filter((field) => field !== 'isBodyweight' && typedValue(row, field) !== '') };
  // Without a template, at least drop the previous exercise's load.
  return fill(switched, template ?? { weight: '', isBodyweight: false, reps: row.reps });
}

function typedValue(row: DraftExercise, field: string): string | undefined {
  if (field === 'weight') return shownSetWeights(row).join('');
  if (field === 'sets') return row.sets;
  if (/^w\d+$/.test(field)) return shownSetWeights(row)[Number(field.slice(1))] ?? '';
  return row.reps[Number(field.slice(3))];
}

// The edits below take the stored row and, where the row count matters, the
// row as shown. Prefilled values are never copied into the stored row.
function withTyped(row: DraftExercise, ...fields: string[]): string[] {
  return [...new Set([...(row.typed ?? []), ...fields])];
}

function resize(reps: string[], count: number): string[] {
  return Array.from({ length: count }, (_, i) => reps[i] ?? '');
}

// The weight typed on a set also goes to the later sets that had the same one
// and were never typed, so identical sets take a single entry.
export function editWeight(row: DraftExercise, shown: DraftExercise, weight: string, index = 0): DraftExercise {
  const current = shownSetWeights(shown);
  const typed = new Set(row.typed);
  const next = current.map((value, i) =>
    i === index || (i > index && value === current[index] && !typed.has(`w${i}`)) ? weight : value);
  // Keep the toggle as shown, or the field being typed in could disappear.
  return withWeights({ ...row, isBodyweight: shown.isBodyweight, typed: withTyped(row, 'weight', `w${index}`) }, next);
}

export function editBodyweight(row: DraftExercise, isBodyweight: boolean): DraftExercise {
  const typed = withTyped(row, 'isBodyweight', 'weight').filter((field) => !/^w\d+$/.test(field));
  return withWeights({ ...row, isBodyweight, weight: '', typed }, []);
}

export function editSets(row: DraftExercise, shown: DraftExercise, sets: string): DraftExercise {
  const parsed = Number(sets);
  // Keep the visible rep rows while the field is being retyped.
  const count = sets !== '' && parsed >= 1 ? parsed : shown.reps.length;
  const typed = withTyped(row, 'sets').filter((field) => !/^(rep|w)\d+$/.test(field) || Number(field.replace(/\D/g, '')) < count);
  const next = { ...row, sets, reps: resize(row.reps, count), typed };
  return row.setWeights ? withWeights(next, row.setWeights.slice(0, count)) : next;
}

export function editRep(row: DraftExercise, shown: DraftExercise, index: number, value: string): DraftExercise {
  const reps = resize(row.reps, Math.max(shown.reps.length, index + 1));
  reps[index] = value;
  return { ...row, reps, typed: withTyped(row, `rep${index}`) };
}

export function formatPreviousPerformance(last: LastExercisePerformance): string {
  const perSet = perSetWeightsLabel(last.setWeights, last.isBodyweight);
  const load = perSet ?? (last.isBodyweight
    ? `Corporal${last.weight ? ` +${last.weight} lbs` : ''}`
    : last.weight === null ? 'sin peso' : `${last.weight} lbs`);
  const sets = `${last.reps.length} ${last.reps.length === 1 ? 'serie' : 'series'}`;
  return `Anterior (${formatDayLabel(last.workoutDate)}): ${load} · ${sets} · ${last.reps.join(', ')} reps`;
}

export function hasUnsavedWorkoutChanges(
  workout: Pick<Workout, 'exercises' | 'comments' | 'durationSeconds'>,
  state: { rows: DraftExercise[]; comments: string; durationSeconds: number },
): boolean {
  const content = (rows: DraftExercise[]) =>
    JSON.stringify(rows.map((row) => [row.name, shownSetWeights(row), row.isBodyweight, row.sets, row.reps]));
  return state.durationSeconds !== workout.durationSeconds
    || state.comments !== (workout.comments ?? '')
    || content(state.rows) !== content(rowsFromWorkout(workout));
}

// What the API rejects, in the user's words.
export function saveErrors(durationSeconds: number, rows: DraftExercise[]): string[] {
  const errors: string[] = [];
  if (durationSeconds === 0) errors.push('La duración es 0: usa el cronómetro o el rango de horas.');
  const blank = rows.filter((row) => row.reps.some((rep) => !(Number(rep) >= 1))).map((row) => row.name);
  if (blank.length > 0) errors.push(`Faltan repeticiones (mínimo 1) en: ${blank.join(', ')}.`);
  return errors;
}

export function toExerciseInput(row: DraftExercise): CreateWorkoutExerciseInput {
  const weights = shownSetWeights(row).map((value) =>
    value.trim() === '' || !Number.isFinite(Number(value)) ? null : Number(value));
  const uniform = weights.every((value) => value === weights[0]);
  const loads = weights.filter((value): value is number => value !== null);
  return {
    exerciseId: row.exerciseId,
    name: row.name.trim(),
    // When the sets differ, `weight` is the heaviest one.
    weight: uniform ? weights[0] ?? null : loads.length > 0 ? Math.max(...loads) : null,
    isBodyweight: row.isBodyweight,
    sets: Number(row.sets) || row.reps.length,
    reps: row.reps.map((rep) => Number(rep) || 0),
    ...(uniform ? {} : { setWeights: weights }),
  };
}
