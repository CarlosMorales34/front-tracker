'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, ModalCancelButton } from '../../../shared/components/ui/Modal';
import { PlusIcon, TrashIcon } from '../../../shared/components/icons/icons';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { clearDraft, loadDraft, saveDraft } from '../../../shared/lib/local-draft';
import { WEEKDAY_FULL_LABELS, getWeekdayOfDateIso } from '../../../shared/lib/week';
import { CatalogExercise, CreateWorkoutInput, ExerciseRecords, LastExercisePerformance, UpdateWorkoutInput, Workout, WorkoutRoutine } from '../types/workout.types';
import { ExercisePicker } from './ExercisePicker';
import { RestTimer, RestTimerHandle } from './RestTimer';
import { Stepper } from './Stepper';
import { trainingErrorMessage } from '../services/training-fetch';
import { pickerCatalog, routinesForDate } from '../utils/training-schedule';
import {
  DraftExercise,
  applyLastPerformance,
  changeExercise,
  editBodyweight,
  editRep,
  editSets,
  editWeight,
  findLastPerformance,
  formatPreviousPerformance,
  hasUnsavedWorkoutChanges,
  restoredRow,
  routineTemplate,
  rowsFromRoutine,
  rowsFromWorkout,
  saveErrors,
  shownSetWeights,
  toExerciseInput,
} from '../utils/exercise-prefill';
import { beatenRecords } from '../utils/records';
import { removeRow, restDue, toggleDone } from '../utils/supersets';
import { holdScreenAwake } from '../utils/wake-lock';
import { WEIGHT_STEP, WEIGHT_UNIT } from '../utils/steppers';
import { sanitizeInt } from '../../../shared/lib/numeric-input';
import { formatMMSS, formatDurationLabel } from '../utils/workout-format';
import styles from './training.module.css';

// Un solo borrador activo a la vez -- protege contra perder lo escrito en
// una sesión en vivo si se cierra o recarga la pestaña por accidente. Solo
// aplica al crear (editar ya tiene los datos reales guardados en el
// servidor, no necesita autoguardado local).
const DRAFT_KEY = 'new-workout';
const NO_HISTORY: LastExercisePerformance[] = [];
const NO_RECORDS: ExerciseRecords[] = [];

interface WorkoutDraft {
  workoutDate?: string;
  timeMode: 'timer' | 'range';
  elapsedSeconds: number;
  rangeStart: string;
  rangeEnd: string;
  draftExercises: DraftExercise[];
  comments: string;
  appliedRoutineId: string | null;
}

interface NewWorkoutModalProps {
  catalog: CatalogExercise[];
  onCatalogCreated: (exercise: CatalogExercise) => void;
  workout?: Workout;
  routines?: WorkoutRoutine[];
  routinesReady?: boolean;
  routinesUnavailable?: boolean;
  // Día seleccionado en WorkoutDayChipStrip -- solo aplica al crear (editar
  // conserva la fecha original del workout, ver handleSave).
  defaultDate?: string;
  onClose: () => void;
  onSave: (input: CreateWorkoutInput) => Promise<void>;
  onUpdate?: (id: string, input: UpdateWorkoutInput) => Promise<void>;
  // Último registro por ejercicio para precargar al crear; null mientras carga.
  lastPerformance?: LastExercisePerformance[] | null;
  records?: ExerciseRecords[];
  loadFailures?: string[];
  onRetry?: () => void;
}

function rangeDurationSeconds(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  let mins = (eh! * 60 + em!) - (sh! * 60 + sm!);
  if (mins < 0) mins += 24 * 60;
  return mins * 60;
}

export function NewWorkoutModal({ workout, routines = [], routinesReady = true, routinesUnavailable = false, defaultDate, catalog, onCatalogCreated, onClose, onSave, onUpdate, lastPerformance, records = NO_RECORDS, loadFailures = [], onRetry }: NewWorkoutModalProps) {
  const isEditing = workout !== undefined;
  const restTimer = useRef<RestTimerHandle>(null);
  useEffect(() => holdScreenAwake(), []);
  const dayRoutines = useMemo(() => defaultDate ? routinesForDate(routines, defaultDate) : [], [routines, defaultDate]);
  const defaultRoutine = !isEditing && dayRoutines.length === 1 ? dayRoutines[0] : undefined;
  const initialized = useRef(isEditing || routinesReady);
  const interacted = useRef(false);
  const [showAllExercises, setShowAllExercises] = useState(isEditing);
  // Editar no tiene cronómetro corriendo -- el tiempo ya quedó fijo al
  // guardar la sesión, así que se precarga como duración "congelada" en vez
  // de reanudar un timer que nunca existió en ese modo.
  const [timeMode, setTimeMode] = useState<'timer' | 'range'>('timer');
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(workout?.durationSeconds ?? 0);
  const [, forceTick] = useState(0);
  const timerStartedAtRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [rangeStart, setRangeStart] = useState('18:00');
  const [rangeEnd, setRangeEnd] = useState('19:00');

  const nextIdRef = useRef(workout?.exercises.length ?? (routinesReady ? defaultRoutine?.exercises.length : undefined) ?? 1);
  const [draftExercises, setDraftExercises] = useState<DraftExercise[]>(() =>
    workout
      ? rowsFromWorkout(workout)
      : routinesReady && defaultRoutine ? rowsFromRoutine(defaultRoutine)
        : [{ id: 0, name: '', weight: '', isBodyweight: false, sets: '1', reps: [''] }],
  );
  const [comments, setComments] = useState(workout?.comments ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Qué rutina se usó como plantilla (si alguna) -- se guarda con el
  // entrenamiento como su origen, para poder filtrar el historial después.
  const [appliedRoutineId, setAppliedRoutineId] = useState<string | null>(workout?.sourceRoutineId ?? (routinesReady ? defaultRoutine?.id ?? null : null));
  const appliedRoutine = routines.find(routine => routine.id === appliedRoutineId);
  const visibleRoutines = showAllExercises ? routines : [...dayRoutines, ...(appliedRoutine && !dayRoutines.includes(appliedRoutine) ? [appliedRoutine] : [])];
  const pickerRoutines = appliedRoutine ? [appliedRoutine] : dayRoutines;
  const exerciseCatalog = pickerCatalog(catalog, pickerRoutines, showAllExercises);

  // Borrador local sin recuperar todavía -- se ofrece antes de aplicarlo
  // solo, para no pisar lo que el usuario ya haya empezado a escribir en
  // esta apertura del modal.
  const [pendingDraft, setPendingDraft] = useState<WorkoutDraft | null>(null);
  const [draftChecked, setDraftChecked] = useState(isEditing);

  // Prefill is derived on each render rather than copied into state, so history
  // that arrives late fills only what the user has not entered.
  const history = (!isEditing && lastPerformance) || NO_HISTORY;
  const exerciseViews = useMemo(() => draftExercises.map((row) => {
    const last = findLastPerformance(history, row, catalog);
    return { last, shown: applyLastPerformance(row, last) };
  }), [draftExercises, history, catalog]);
  const shownExercises = useMemo(() => exerciseViews.map((view) => view.shown), [exerciseViews]);

  useEffect(() => {
    if (isEditing) return;
    const stored = loadDraft<WorkoutDraft>(DRAFT_KEY);
    if (stored) setPendingDraft(stored.value);
    setDraftChecked(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialized.current || !routinesReady || !draftChecked || pendingDraft) return;
    initialized.current = true;
    if (interacted.current || !defaultRoutine) return;
    nextIdRef.current = defaultRoutine.exercises.length;
    setDraftExercises(rowsFromRoutine(defaultRoutine));
    setAppliedRoutineId(defaultRoutine.id);
  }, [routinesReady, draftChecked, pendingDraft, defaultRoutine]);

  const recoverDraft = () => {
    if (!pendingDraft) return;
    initialized.current = true;
    interacted.current = true;
    setTimeMode(pendingDraft.timeMode);
    setElapsedSeconds(pendingDraft.elapsedSeconds);
    setRangeStart(pendingDraft.rangeStart);
    setRangeEnd(pendingDraft.rangeEnd);
    setDraftExercises(pendingDraft.draftExercises.map(restoredRow));
    setComments(pendingDraft.comments);
    setAppliedRoutineId(pendingDraft.appliedRoutineId);
    if (pendingDraft.appliedRoutineId && !dayRoutines.some(routine => routine.id === pendingDraft.appliedRoutineId)) setShowAllExercises(true);
    nextIdRef.current = Math.max(-1, ...pendingDraft.draftExercises.map(row => row.id)) + 1;
    setPendingDraft(null);
  };

  const discardDraft = () => {
    clearDraft(DRAFT_KEY);
    setPendingDraft(null);
  };

  // Autoguardado: cualquier cambio en el borrador se persiste localmente,
  // debounced para no escribir en cada tecla. No corre mientras hay un
  // borrador pendiente de recuperar/descartar (evitaría pisarlo con el
  // estado en blanco inicial) ni en modo edición.
  useEffect(() => {
    if (isEditing || !routinesReady || !initialized.current || !draftChecked || pendingDraft) return;
    const baseline = defaultRoutine ? rowsFromRoutine(defaultRoutine) : [{ id: 0, name: '', weight: '', isBodyweight: false, sets: '1', reps: [''] }];
    // Opening a prefilled form alone should not create a recoverable draft.
    if (timeMode === 'timer' && elapsedSeconds === 0 && !timerRunning && rangeStart === '18:00' && rangeEnd === '19:00' && !comments &&
      appliedRoutineId === (defaultRoutine?.id ?? null) && JSON.stringify(draftExercises) === JSON.stringify(baseline)) {
      if (!savingRef.current) clearDraft(DRAFT_KEY);
      return;
    }
    const timeout = setTimeout(() => {
      saveDraft<WorkoutDraft>(DRAFT_KEY, {
        workoutDate: defaultDate,
        timeMode,
        elapsedSeconds: currentElapsed(),
        rangeStart,
        rangeEnd,
        draftExercises: shownExercises,
        comments,
        appliedRoutineId,
      });
    }, 500);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, routinesReady, draftChecked, pendingDraft, timeMode, elapsedSeconds, timerRunning, rangeStart, rangeEnd, draftExercises, shownExercises, comments, appliedRoutineId, defaultDate, defaultRoutine]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const currentElapsed = () =>
    elapsedSeconds + (timerRunning && timerStartedAtRef.current ? Math.floor((Date.now() - timerStartedAtRef.current) / 1000) : 0);

  const startTimer = () => {
    timerStartedAtRef.current = Date.now();
    setTimerRunning(true);
    intervalRef.current = setInterval(() => forceTick((n) => n + 1), 1000);
  };

  const pauseTimer = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setElapsedSeconds(currentElapsed());
    setTimerRunning(false);
  };

  const resetTimer = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setTimerRunning(false);
    setElapsedSeconds(0);
    timerStartedAtRef.current = null;
  };

  const addDraftExercise = () => {
    interacted.current = true;
    setDraftExercises((prev) => [
      ...prev,
      { id: nextIdRef.current++, name: '', weight: '', isBodyweight: false, sets: '3', reps: ['', '', ''] },
    ]);
  };

  const applyRoutine = (routineId: string) => {
    const routine = routines.find((r) => r.id === routineId);
    if (!routine) return;
    interacted.current = true;
    nextIdRef.current = routine.exercises.length;
    setDraftExercises(rowsFromRoutine(routine));
    setAppliedRoutineId(routineId);
  };

  const removeDraftExercise = (id: number) => {
    interacted.current = true;
    setDraftExercises((prev) => removeRow(prev, id));
  };

  const markSet = (id: number, setIndex: number, done: boolean) => {
    interacted.current = true;
    const mark = (row: DraftExercise) => (row.id === id ? toggleDone(row, setIndex, done) : row);
    if (done && restDue(shownExercises.map(mark), id, setIndex)) restTimer.current?.start();
    setDraftExercises((prev) => prev.map(mark));
  };

  const editExercise = (id: number, edit: (row: DraftExercise, shown: DraftExercise) => DraftExercise) => {
    interacted.current = true;
    const shown = shownExercises.find((ex) => ex.id === id);
    setDraftExercises((prev) => prev.map((ex) => (ex.id === id ? edit(ex, shown ?? ex) : ex)));
  };

  const selectExercise = (id: number, exercise: { id?: string; name: string }) => {
    const templateRoutines = isEditing ? [] : [...(appliedRoutine ? [appliedRoutine] : []), ...dayRoutines];
    editExercise(id, (row) => changeExercise(row, exercise, catalog, routineTemplate(templateRoutines, exercise, catalog)));
  };

  const readDuration = () => (timeMode === 'range' ? rangeDurationSeconds(rangeStart, rangeEnd) : currentElapsed());

  // `interacted` is always set together with a state change, so it is current here.
  const hasUnsavedChanges = timerRunning || (workout === undefined
    ? elapsedSeconds > 0 || interacted.current
    : hasUnsavedWorkoutChanges(workout, {
      rows: shownExercises,
      comments,
      durationSeconds: timeMode === 'range' ? rangeDurationSeconds(rangeStart, rangeEnd) : elapsedSeconds,
    }));

  // Closing a new workout discards it, so its draft goes too. An older draft
  // still waiting for an answer was not part of this form and stays.
  const handleClose = () => {
    if (!isEditing && !pendingDraft) clearDraft(DRAFT_KEY);
    onClose();
  };

  const handleSave = async () => {
    if (savingRef.current || (!isEditing && !routinesReady)) return;
    const validExercises = shownExercises.filter((ex) => ex.name.trim().length > 0);
    if (validExercises.length === 0) {
      setSaveError('Selecciona al menos un ejercicio.');
      return;
    }

    const durationSeconds = readDuration();
    const errors = saveErrors(durationSeconds, validExercises);
    if (errors.length > 0) {
      setSaveError(errors.join(' '));
      return;
    }

    savingRef.current = true;
    if (timerRunning) pauseTimer();

    const exercises = validExercises.map(toExerciseInput);
    const comment = comments.trim().length > 0 ? comments.trim() : null;

    setIsSaving(true);
    setSaveError(null);
    try {
      if (isEditing && workout && onUpdate) {
        await onUpdate(workout.id, { workoutDate: workout.workoutDate, durationSeconds, comments: comment, exercises });
      } else {
        if (!pendingDraft) saveDraft<WorkoutDraft>(DRAFT_KEY, {
          workoutDate: defaultDate,
          timeMode,
          elapsedSeconds: durationSeconds,
          rangeStart,
          rangeEnd,
          draftExercises: shownExercises,
          comments,
          appliedRoutineId,
        });
        await onSave({ workoutDate: defaultDate, sourceRoutineId: appliedRoutineId, durationSeconds, comments: comment, exercises });
        if (!pendingDraft) clearDraft(DRAFT_KEY);
      }
    } catch (error) {
      setSaveError(trainingErrorMessage(error, 'No se pudo guardar el entrenamiento.'));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <Modal title={isEditing ? 'Editar entrenamiento' : 'Nuevo entrenamiento'} onClose={handleClose} hasUnsavedChanges={hasUnsavedChanges}>
      <div className={uiStyles.modalForm}>
        {!isEditing && defaultDate && <p className={uiStyles.cardNote}>{WEEKDAY_FULL_LABELS[getWeekdayOfDateIso(defaultDate)]} · {defaultDate}{appliedRoutine ? ` · ${appliedRoutine.name}` : ''}</p>}
        {loadFailures.length > 0 && (
          <div role="alert">
            <p>No se pudo cargar: {loadFailures.join(', ')}.</p>
            {onRetry && <button type="button" onClick={onRetry}>Reintentar</button>}
          </div>
        )}
        {!isEditing && lastPerformance === null && !loadFailures.includes('registros anteriores') && <p role="status">Cargando tus registros anteriores…</p>}
        {pendingDraft && (
          <div className={uiStyles.card} style={{ padding: '0.85rem 1rem' }}>
            <p className={uiStyles.cardNote} style={{ marginBottom: '0.65rem' }}>
              Borrador pendiente{pendingDraft.workoutDate ? ` del ${pendingDraft.workoutDate}` : ' de un entrenamiento anterior'}.
            </p>
            <div className={uiStyles.modalActions} style={{ marginTop: 0 }}>
              <button type="button" className={uiStyles.modalCancelButton} onClick={discardDraft}>
                Descartar
              </button>
              <button type="button" className={uiStyles.modalPrimaryButton} onClick={recoverDraft}>
                {pendingDraft.workoutDate && pendingDraft.workoutDate !== defaultDate ? `Recuperar para ${defaultDate}` : 'Recuperar borrador'}
              </button>
            </div>
          </div>
        )}

        <div className={styles.modalTabToggle} style={{ marginBottom: '0.9rem' }}>
          <button type="button" data-selected={timeMode === 'timer'} onClick={() => setTimeMode('timer')}>
            Cronómetro
          </button>
          <button type="button" data-selected={timeMode === 'range'} onClick={() => setTimeMode('range')}>
            Rango de horas
          </button>
        </div>

        {timeMode === 'timer' ? (
          <div className={`${uiStyles.card} ${styles.timerCard}`}>
            <p className={uiStyles.cardLabel}>Tiempo de la rutina</p>
            <div className={styles.timerDisplay}>{formatMMSS(currentElapsed())}</div>
            <div className={styles.timerActions}>
              {timerRunning ? (
                <button type="button" className={styles.timerButton} onClick={pauseTimer}>
                  Pausar
                </button>
              ) : (
                <button type="button" className={`${styles.timerButton} ${styles.timerButtonPrimary}`} onClick={startTimer}>
                  {elapsedSeconds > 0 ? 'Reanudar' : 'Iniciar'}
                </button>
              )}
              <button type="button" className={styles.timerButton} onClick={resetTimer}>
                Reiniciar
              </button>
            </div>
          </div>
        ) : (
          <div className={`${uiStyles.card} ${styles.rangeCard}`}>
            <p className={uiStyles.cardLabel}>Duración por rango de horas</p>
            <div className={styles.rangeRow}>
              <input type="time" value={rangeStart} onChange={(event) => { interacted.current = true; setRangeStart(event.target.value); }} />
              <span>–</span>
              <input type="time" value={rangeEnd} onChange={(event) => { interacted.current = true; setRangeEnd(event.target.value); }} />
            </div>
            <p className={styles.rangeDurationLabel}>{formatDurationLabel(rangeDurationSeconds(rangeStart, rangeEnd))}</p>
          </div>
        )}

        {!isEditing && !routinesReady && <p role="status">Cargando rutina del día…</p>}
        {!isEditing && routinesReady && dayRoutines.length === 0 && !appliedRoutine && <p className={uiStyles.cardNote}>
          {routinesUnavailable ? 'No se pudo cargar la rutina del día. Puedes registrar un entrenamiento libre.' : 'Sin rutina asignada a esta fecha.'}
        </p>}
        {!isEditing && <label className={styles.scheduleToggle}><input type="checkbox" checked={showAllExercises} onChange={event => setShowAllExercises(event.target.checked)} />Otras rutinas y ejercicios</label>}
        {visibleRoutines.length > 0 && (
          <label className={uiStyles.modalLabel}>
            Rutina
            <select
              className={uiStyles.modalInput}
              value={appliedRoutineId ?? ''}
              onChange={(event) => { if (event.target.value) applyRoutine(event.target.value); }}
            >
              <option value="" disabled>
                Elegir rutina para precargar ejercicios…
              </option>
              {visibleRoutines.map((routine) => (
                <option key={routine.id} value={routine.id}>
                  {routine.name}
                  {(routine.weekdays ?? (routine.weekday === null ? [] : [routine.weekday])).length > 0 && ` · ${(routine.weekdays ?? (routine.weekday === null ? [] : [routine.weekday])).map(day => WEEKDAY_FULL_LABELS[day]).join(', ')}`}
                </option>
              ))}
            </select>
          </label>
        )}

        {exerciseViews.map(({ shown: ex, last }, position) => {
          const weights = shownSetWeights(ex);
          const inSuperset = ex.linkedNext || exerciseViews[position - 1]?.shown.linkedNext;
          const beaten = ex.name ? beatenRecords(toExerciseInput(ex), records, catalog) : [];
          return (
            <div key={ex.id} className={styles.draftExerciseBlock} data-superset={!isEditing && inSuperset ? true : undefined}>
              <div className={styles.draftExerciseTop}>
                <ExercisePicker catalog={exerciseCatalog} exerciseId={ex.exerciseId} name={ex.name} onCreated={onCatalogCreated} allowCreate={showAllExercises || pickerRoutines.length === 0}
                  onSelect={exercise => selectExercise(ex.id, exercise)} />
                <button
                  type="button"
                  className={uiStyles.iconInlineButton}
                  onClick={() => removeDraftExercise(ex.id)}
                  aria-label="Quitar ejercicio"
                >
                  <TrashIcon />
                </button>
              </div>
              {last && <p className={uiStyles.cardNote}>{formatPreviousPerformance(last)}</p>}
              <label className={styles.bodyweightToggle}>
                <input
                  type="checkbox"
                  className={styles.bodyweightCheckbox}
                  checked={ex.isBodyweight}
                  onChange={(event) => editExercise(ex.id, (row) => editBodyweight(row, event.target.checked))}
                />
                Peso corporal
              </label>
              <div className={styles.draftExerciseRow}>
                <input
                  className={styles.draftSmallInput}
                  type="text"
                  inputMode="numeric"
                  placeholder="series"
                  value={ex.sets}
                  onChange={(event) => editExercise(ex.id, (row, visible) => editSets(row, visible, sanitizeInt(event.target.value)))}
                />
                <span className={styles.draftInlineLabel}>series</span>
              </div>
              <div className={styles.setGrid} data-bodyweight={ex.isBodyweight} data-live={!isEditing}>
                <span className={styles.draftInlineLabel}>#</span>
                {!ex.isBodyweight && <span className={styles.setColumnLabel}>Peso ({WEIGHT_UNIT})</span>}
                <span className={styles.setColumnLabel}>Reps</span>
                {!isEditing && <span className={styles.setColumnLabel}>Hecha</span>}
                {ex.reps.map((rep, index) => (
                  <div key={index} className={styles.setRow}>
                    <span className={styles.draftInlineLabel}>{index + 1}</span>
                    {!ex.isBodyweight && (
                      <Stepper
                        label={`peso serie ${index + 1}`}
                        value={weights[index] ?? ''}
                        step={WEIGHT_STEP}
                        min={0}
                        decimal
                        onChange={(value) => editExercise(ex.id, (row, visible) => editWeight(row, visible, value, index))}
                      />
                    )}
                    <Stepper
                      label={`reps serie ${index + 1}`}
                      value={rep}
                      step={1}
                      min={1}
                      onChange={(value) => editExercise(ex.id, (row, visible) => editRep(row, visible, index, value))}
                    />
                    {!isEditing && (
                      <label className={styles.setDone}>
                        <input
                          type="checkbox"
                          aria-label={`Serie ${index + 1} hecha`}
                          checked={ex.done?.[index] ?? false}
                          onChange={(event) => markSet(ex.id, index, event.target.checked)}
                        />
                      </label>
                    )}
                  </div>
                ))}
              </div>
              {beaten.length > 0 && <p className={styles.recordFlag} role="status">🏆 Nuevo récord: {beaten.join(', ')}</p>}
              {!isEditing && position < exerciseViews.length - 1 && (
                <label className={styles.bodyweightToggle}>
                  <input
                    type="checkbox"
                    className={styles.bodyweightCheckbox}
                    checked={ex.linkedNext ?? false}
                    onChange={(event) => editExercise(ex.id, (row) => ({ ...row, linkedNext: event.target.checked }))}
                  />
                  Biserie con el siguiente (descanso después de los dos)
                </label>
              )}
            </div>
          );
        })}
        <button type="button" className={styles.addExerciseButton} onClick={addDraftExercise}>
          <PlusIcon /> Agregar ejercicio
        </button>

        <label className={uiStyles.modalLabel}>
          Comentarios de la sesión
          <textarea
            className={uiStyles.modalInput}
            rows={3}
            placeholder="¿Cómo te sentiste? ¿Algo a ajustar?"
            value={comments}
            onChange={(event) => { interacted.current = true; setComments(event.target.value); }}
          />
        </label>

        <div className={`${uiStyles.modalActions} ${styles.trainingModalActions} ${styles.workoutActions}`}>
          <RestTimer ref={restTimer} />
          {saveError && <p role="alert" className={styles.workoutSaveError}>{saveError}</p>}
          <div className={styles.workoutButtons}>
            <ModalCancelButton className={uiStyles.modalCancelButton}>
              Cancelar
            </ModalCancelButton>
            <button type="button" className={uiStyles.modalPrimaryButton} onClick={handleSave} disabled={isSaving || (!isEditing && !routinesReady)}>
              {isEditing ? 'Guardar cambios' : 'Guardar entrenamiento'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
