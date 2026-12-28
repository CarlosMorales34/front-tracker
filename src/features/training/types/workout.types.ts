export interface WorkoutExercise {
  exerciseId?: string | null;
  id: string;
  name: string;
  // Para ejercicios de peso corporal (dominadas, lagartijas), `weight` deja
  // de ser "cuánto pesas" y pasa a ser peso ADICIONAL opcional (ej.
  // dominadas lastradas) -- null/0 = sin peso extra.
  weight: number | null;
  isBodyweight: boolean;
  sets: number;
  reps: number[];
  // One weight per set. Missing only in responses cached before per-set weights.
  setWeights?: (number | null)[];
}

export interface Workout {
  id: string;
  workoutDate: string;
  sourceRoutineId: string | null;
  durationSeconds: number;
  comments: string | null;
  exercises: WorkoutExercise[];
}

// What the user did the last time they trained an exercise.
export interface LastExercisePerformance {
  exerciseId: string | null;
  name: string;
  workoutDate: string;
  weight: number | null;
  isBodyweight: boolean;
  sets: number;
  reps: number[];
  setWeights?: (number | null)[];
}

export interface DatedRecord {
  value: number;
  date: string;
}

// Personal records of one exercise over the whole history.
export interface ExerciseRecords {
  exerciseId: string | null;
  name: string;
  maxWeight: DatedRecord | null;
  bestOneRepMax: (DatedRecord & { weight: number; reps: number }) | null;
  bestBodyweightReps: DatedRecord | null;
}

export interface CreateWorkoutExerciseInput {
  exerciseId?: string | null;
  name: string;
  weight: number | null;
  isBodyweight: boolean;
  sets: number;
  reps: number[];
  // Sent only when the sets differ.
  setWeights?: (number | null)[];
}

export interface CreateWorkoutInput {
  workoutDate?: string;
  sourceRoutineId?: string | null;
  durationSeconds: number;
  comments: string | null;
  exercises: CreateWorkoutExerciseInput[];
}

export interface UpdateWorkoutInput {
  workoutDate: string;
  durationSeconds: number;
  comments: string | null;
  exercises: CreateWorkoutExerciseInput[];
}

export interface WorkoutRoutineExercise {
  exerciseId?: string | null;
  id: string;
  name: string;
  targetSets: number;
  targetReps: number;
  suggestedWeight: number | null;
  isBodyweight: boolean;
  // Missing only in responses cached before supersets.
  supersetWithNext?: boolean;
}

export interface WorkoutRoutine {
  weekdays?: number[];
  id: string;
  name: string;
  weekday: number | null;
  exercises: WorkoutRoutineExercise[];
}

export interface WorkoutRoutineExerciseInput {
  exerciseId?: string | null;
  name: string;
  targetSets: number;
  targetReps: number;
  suggestedWeight: number | null;
  isBodyweight: boolean;
  supersetWithNext?: boolean;
}

export interface WorkoutRoutineInput {
  weekdays?: number[];
  name: string;
  weekday: number | null;
  exercises: WorkoutRoutineExerciseInput[];
}

export interface SessionVolumeExercise {
  name: string;
  weight: number | null;
  sets: number;
  reps: number[];
}

export interface SessionVolumePoint {
  workoutDate: string;
  sourceRoutineId: string | null;
  volume: number;
  exercises: SessionVolumeExercise[];
}

export interface ExercisePerformanceSeries {
  name: string;
  history: { workoutDate: string; sourceRoutineId: string | null; weight: number | null; totalReps: number }[];
}

export interface WorkoutPerformance {
  sessions: SessionVolumePoint[];
  exercises: ExercisePerformanceSeries[];
}

// Racha de ENTRENAMIENTO -- distinta de la racha de Actividades del Home.
export interface TrainingStreak {
  days: number;
  hasData: boolean;
}

// Días (0=domingo..6=sábado) que el usuario marcó como descanso -- no
// rompen la racha de entrenamiento aunque no haya sesión ese día.
export interface TrainingSettings {
  restWeekdays: number[];
}

// Same list as the API.
export const MUSCLE_GROUPS = ['Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps', 'Piernas', 'Glúteos', 'Core', 'Otro'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export interface CatalogExercise {
  id: string;
  name: string;
  aliases: string[];
  recordCount: number;
  // Absent while the server cannot store it; null = not classified.
  muscleGroup?: MuscleGroup | null;
}
