'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { BarbellIcon, CaretLeftIcon, CaretRightIcon, ScaleIcon } from '../../../shared/components/icons/icons';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { OfflineQueuedError } from '../../../shared/lib/api-client';
import {
  addWeeks,
  formatWeekRangeLabel,
  getTodayIso,
  getWeekdayOfDateIso,
  WEEKDAY_FULL_LABELS,
} from '../../../shared/lib/week';
import { MeasurementModal } from '../../body-progress/components/MeasurementModal';
import { bodyProgressApi } from '../../body-progress/services/body-progress.api';
import { BodyProgressSummary, MeasurementFields } from '../../body-progress/types/body-progress.types';
import { formatSignedKg, formatWeightKg } from '../../body-progress/utils/units';
import { NewWorkoutModal } from '../../training/components/NewWorkoutModal';
import { workoutApi } from '../../training/services/workout.api';
import { workoutRoutineApi } from '../../training/services/workout-routine.api';
import { exerciseCatalogApi } from '../../training/services/exercise-catalog.api';
import { getTrainingWeekStartIso } from '../../training/utils/training-schedule';
import { CatalogExercise, CreateWorkoutInput, LastExercisePerformance, Workout, WorkoutRoutine } from '../../training/types/workout.types';
import styles from './health-summary.module.css';

function formatAccumulatedDuration(totalSeconds: number): string {
  const totalMinutes = Math.round(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours === 0 ? `${minutes} min` : `${hours} h ${minutes} min`;
}

// Agrega, en un solo vistazo, lo que ya vive por separado en Progreso
// corporal y Entrenamientos -- los consume SOLO a través de sus
// services/components públicos (bodyProgressApi, workoutApi,
// workoutRoutineApi, MeasurementModal, NewWorkoutModal). Nunca lee sus
// tablas ni su estado interno directo: es una dependencia de ESTE resumen
// hacia esos dos módulos, nunca al revés, así que no crea el acoplamiento
// cruzado que el rediseño buscaba evitar entre Progreso corporal y
// Entrenamientos.
export function HealthSummaryView() {
  const { user, accessToken } = useAuth();
  if (!user || !accessToken) return null;
  return <HealthSummaryContent key={user.id} userId={user.id} accessToken={accessToken} />;
}

function HealthSummaryContent({ userId, accessToken }: { userId: string; accessToken: string }) {
  const [weekStart, setWeekStart] = useState(getTrainingWeekStartIso);
  const [bodySummary, setBodySummary] = useState<BodyProgressSummary | null>(null);
  const [workoutWeek, setWorkoutWeek] = useState<{ week: string; workouts: Workout[] } | null>(null);
  const [routines, setRoutines] = useState<WorkoutRoutine[] | null>(null);
  const [catalog, setCatalog] = useState<CatalogExercise[]>([]);
  const [lastPerformance, setLastPerformance] = useState<LastExercisePerformance[] | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(previous => previous + 1), []);
  const [isMeasurementModalOpen, setMeasurementModalOpen] = useState(false);
  const [isWorkoutModalOpen, setWorkoutModalOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const context = { userId, signal: controller.signal };
    setFailed([]);
    const read = <T,>(section: string, request: Promise<T>, apply: (result: T) => void) => {
      void request.then(result => {
        if (!context.signal.aborted) apply(result);
      }).catch(() => {
        if (!context.signal.aborted) setFailed(previous => [...previous, section]);
      });
    };
    read('progreso corporal', bodyProgressApi.getSummary(accessToken, context), setBodySummary);
    read('sesiones', workoutApi.listForWeek(weekStart, accessToken, context),
      workouts => setWorkoutWeek({ week: weekStart, workouts }));
    read('rutinas', workoutRoutineApi.list(accessToken, context), setRoutines);
    read('catálogo', exerciseCatalogApi.list(accessToken, context), setCatalog);
    read('registros anteriores', workoutApi.getLastPerformance(accessToken, context), setLastPerformance);
    return () => controller.abort();
  }, [weekStart, accessToken, userId, revision]);

  const weekWorkouts = workoutWeek?.week === weekStart ? workoutWeek.workouts : null;
  const today = getTodayIso();
  const todayWeekday = getWeekdayOfDateIso(today);
  const todayRoutine = useMemo(
    () => routines?.find((routine) => (routine.weekdays ?? (routine.weekday === null ? [] : [routine.weekday])).includes(todayWeekday)) ?? null,
    [routines, todayWeekday],
  );
  const hasLoggedToday = weekWorkouts?.some((workout) => workout.workoutDate === today) ?? false;
  // Cada rutina con día fijo recurre una vez por semana -- por eso el total
  // programado de la semana es simplemente cuántas rutinas tienen weekday
  // asignado, sin importar qué semana se esté viendo.
  const scheduledCount = useMemo(() => routines?.reduce((sum, routine) => sum + (routine.weekdays ?? (routine.weekday === null ? [] : [routine.weekday])).length, 0) ?? 0, [routines]);
  const totalDurationSeconds = useMemo(
    () => weekWorkouts?.reduce((sum, workout) => sum + workout.durationSeconds, 0) ?? 0,
    [weekWorkouts],
  );

  // Si no hay red, apiFetch encola la mutación sola y lanza
  // OfflineQueuedError en vez de un error real -- mismo criterio que
  // TrainingView/BodyProgressView: se trata como éxito, no como falla.
  const ignoreIfQueued = (error: unknown) => {
    if (!(error instanceof OfflineQueuedError)) throw error;
  };

  const handleSaveMeasurement = async (fields: MeasurementFields) => {
    try {
      await bodyProgressApi.createMeasurement(fields, accessToken);
    } catch (error) {
      ignoreIfQueued(error);
    }
    setMeasurementModalOpen(false);
    refresh();
  };

  const handleSaveWorkout = async (input: CreateWorkoutInput) => {
    try {
      await workoutApi.create(input, accessToken);
    } catch (error) {
      ignoreIfQueued(error);
    }
    setWorkoutModalOpen(false);
    refresh();
  };

  return (
    <div>
      {failed.length > 0 && <div role="alert">
        <p>No se pudo actualizar: {failed.join(', ')}.</p>
        <button type="button" onClick={refresh}>Reintentar</button>
      </div>}
      <div className={uiStyles.periodNav}>
        <button
          type="button"
          className={uiStyles.iconOnlyButton}
          onClick={() => setWeekStart((d) => addWeeks(d, -1))}
          aria-label="Semana anterior"
        >
          <CaretLeftIcon />
        </button>
        <span className={uiStyles.periodNavLabel}>{formatWeekRangeLabel(weekStart)}</span>
        <button
          type="button"
          className={uiStyles.iconOnlyButton}
          onClick={() => setWeekStart((d) => addWeeks(d, 1))}
          aria-label="Semana siguiente"
          style={{ transform: 'scaleX(-1)' }}
        >
          <CaretLeftIcon />
        </button>
      </div>

      <div className={uiStyles.metricGrid2} style={{ margin: '0.9rem 0' }}>
        <div className={uiStyles.card}>
          <p className={uiStyles.cardLabel}>Peso actual</p>
          <p className={uiStyles.bigStat}>
            {bodySummary ? (bodySummary.currentWeightKg !== null ? `${formatWeightKg(bodySummary.currentWeightKg)} kg` : 'Sin datos') : '—'}
          </p>
          {bodySummary && bodySummary.deltaVsPreviousPeriod !== null && (
            <p className={uiStyles.cardNote}>{formatSignedKg(bodySummary.deltaVsPreviousPeriod)} kg este mes</p>
          )}
        </div>
        <div className={uiStyles.card}>
          <p className={uiStyles.cardLabel}>Sesiones</p>
          <p className={uiStyles.bigStat}>
            {weekWorkouts ? (scheduledCount > 0 ? `${weekWorkouts.length} de ${scheduledCount}` : weekWorkouts.length) : '—'}
          </p>
          {weekWorkouts && <p className={uiStyles.cardNote}>{formatAccumulatedDuration(totalDurationSeconds)} acumulados</p>}
        </div>
      </div>

      <p className={uiStyles.sectionLabel} style={{ marginBottom: '0.5rem' }}>
        Tus módulos
      </p>

      <Link href="/salud/progreso" className={styles.moduleCard}>
        <div className={styles.moduleCardHeader}>
          <span className={styles.moduleIconBadge}>
            <ScaleIcon width={18} height={18} />
          </span>
          <div className={styles.moduleCardHeaderText}>
            <p className={styles.moduleCardTitle}>Progreso corporal</p>
            <p className={styles.moduleCardSubtitle}>Peso, medidas y evolución</p>
          </div>
          <CaretRightIcon width={14} height={14} className={styles.moduleCardChevron} />
        </div>
        <div className={styles.moduleCardBody}>
          {!bodySummary ? <p className={uiStyles.cardNote}>{failed.includes('progreso corporal') ? 'Resumen no disponible.' : 'Cargando progreso corporal…'}</p> : bodySummary.goal ? (
            <>
              <p className={uiStyles.bigStat}>
                {bodySummary.currentWeightKg !== null
                  ? `${formatWeightKg(bodySummary.currentWeightKg)} kg`
                  : 'Sin mediciones'}
              </p>
              {bodySummary.totalChangeSinceStart !== null && (
                <p className={uiStyles.cardNote}>{formatSignedKg(bodySummary.totalChangeSinceStart)} kg desde el inicio</p>
              )}
              {bodySummary.percentProgress !== null && (
                <div className={uiStyles.progressTrack} style={{ margin: '0.6rem 0' }}>
                  <div
                    className={uiStyles.progressFill}
                    style={{ transform: `scaleX(${Math.min(Math.max(bodySummary.percentProgress, 0), 100) / 100})` }}
                  />
                </div>
              )}
              <div className={styles.goalRow}>
                <span>Inicio: {formatWeightKg(bodySummary.goal.startWeightKg)} kg</span>
                <span>
                  Meta:{' '}
                  {bodySummary.goal.targetWeightKg !== null ? `${formatWeightKg(bodySummary.goal.targetWeightKg)} kg` : '—'}
                </span>
              </div>
            </>
          ) : (
            <p className={uiStyles.cardNote}>Fija una meta en Progreso corporal para ver tu avance aquí.</p>
          )}
        </div>
      </Link>

      <Link href="/salud/entrenamientos" className={styles.moduleCard}>
        <div className={styles.moduleCardHeader}>
          <span className={styles.moduleIconBadge}>
            <BarbellIcon width={18} height={18} />
          </span>
          <div className={styles.moduleCardHeaderText}>
            <p className={styles.moduleCardTitle}>Entrenamientos</p>
            <p className={styles.moduleCardSubtitle}>Rutinas, sesiones y rendimiento</p>
          </div>
          <CaretRightIcon width={14} height={14} className={styles.moduleCardChevron} />
        </div>
        <div className={styles.moduleCardBody}>
          {hasLoggedToday ? (
            <p className={uiStyles.cardNote}>Ya registraste tu entrenamiento de hoy.</p>
          ) : todayRoutine ? (
            <>
              <p className={uiStyles.cardNote}>{WEEKDAY_FULL_LABELS[todayWeekday]} · Tu próximo entrenamiento programado</p>
              <p className={uiStyles.bigStat} style={{ fontSize: '1.15rem', margin: '0.3rem 0 0.2rem' }}>
                {todayRoutine.name}
              </p>
              <p className={uiStyles.cardNote}>{todayRoutine.exercises.length} ejercicios</p>
            </>
          ) : (
            <p className={uiStyles.cardNote}>{routines ? 'Sin rutina programada para hoy.' : failed.includes('rutinas') ? 'Rutinas no disponibles.' : 'Cargando rutinas…'}</p>
          )}
        </div>
      </Link>

      <p className={uiStyles.sectionLabel} style={{ margin: '1.1rem 0 0.5rem' }}>
        Acciones rápidas
      </p>
      <div className={styles.quickActions}>
        <button type="button" className={uiStyles.outlineButton} onClick={() => setMeasurementModalOpen(true)}>
          <ScaleIcon width={16} height={16} /> Registrar peso
        </button>
        <button
          type="button"
          className={`${uiStyles.modalPrimaryButton} ${styles.quickActionPrimary}`}
          onClick={() => setWorkoutModalOpen(true)}
        >
          <BarbellIcon width={16} height={16} /> Entrenar ahora
        </button>
      </div>

      {isMeasurementModalOpen && (
        <MeasurementModal onClose={() => setMeasurementModalOpen(false)} onSave={handleSaveMeasurement} />
      )}
      {isWorkoutModalOpen && (
        <NewWorkoutModal
          catalog={catalog}
          onCatalogCreated={exercise => setCatalog(previous => [...previous.filter(row => row.id !== exercise.id), exercise])}
          routines={routines ?? undefined}
          routinesReady={routines !== null || failed.includes('rutinas')}
          routinesUnavailable={routines === null && failed.includes('rutinas')}
          defaultDate={today}
          lastPerformance={lastPerformance}
          loadFailures={failed.filter(section => ['rutinas', 'catálogo', 'registros anteriores'].includes(section))}
          onRetry={refresh}
          onClose={() => setWorkoutModalOpen(false)}
          onSave={handleSaveWorkout}
        />
      )}
    </div>
  );
}
