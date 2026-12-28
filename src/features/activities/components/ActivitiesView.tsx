'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import { activitySuggestionsApi } from '../../activity-suggestions/services/activity-suggestions.api';
import { ActivitySuggestion } from '../../activity-suggestions/types/activity-suggestions.types';
import { activitiesApi } from '../services/activities.api';
import {
  Activity,
  ActivityGoal,
  ActivityLog,
  Category,
  DayChip,
  FixedRoutine,
  RoutineTimeRange,
  RoutineType,
} from '../types/activities.types';
import {
  addDaysIso,
  formatDateRangeLabel,
  getMonthRange,
  getPreviousMonthRange,
  getTodayIso,
  getWeekDayChips,
  getWeekStartIso,
  shiftWeekIso,
} from '../utils/date-range';
import { computeGoalProgress, describeGoalProgress, isRestDay } from '../utils/goals';
import { computeDurationHours, sumHours } from '../utils/hours';
import { FAILED_SAVE_NOTICE, OFFLINE_SAVE_NOTICE, attemptSave } from '../utils/save';
import { ActivitiesHeader } from './ActivitiesHeader';
import styles from './activities.module.css';
import { ActivityGoalModal } from './ActivityGoalModal';
import { CategoryDistributionCard } from './CategoryDistributionCard';
import { useActivityTimer } from '../context/ActivityTimerContext';
import { CategorySection, GoalView } from './CategorySection';
import { DailyFeedbackSection } from './DailyFeedbackSection';
import { DailyProductivityCard } from './DailyProductivityCard';
import { DayChipStrip } from './DayChipStrip';
import { ActivitiesTab } from './HoySemanaToggle';
import { LoadError } from './LoadError';
import { NewActivityModal } from './NewActivityModal';
import { NewCategoryModal } from './NewCategoryModal';
import { NewRoutineModal } from './NewRoutineModal';
import { RoutineSection, showsInlineSuggestion } from './RoutineSection';
import { SuggestionBanner } from './SuggestionBanner';
import { SuggestionEditor } from './SuggestionEditor';
import { WeeklyComparisonCards } from './WeeklyComparisonCards';
import { WeeklyTable } from './WeeklyTable';

const ZERO_WEEK = [0, 0, 0, 0, 0, 0, 0];
const EMPTY_WEEK: (number | null)[] = [null, null, null, null, null, null, null];
const COLLAPSED_CATEGORIES_STORAGE_KEY = 'vitalis.activities.collapsedCategories';

type RoutineChanges = {
  name?: string;
  icon?: string;
  type?: RoutineType;
  linkedActivityId?: string | null;
  isSleep?: boolean;
};

type TimeRange = { start: string; end: string };

interface ComparisonStat {
  label: string;
  hours: number;
  previousLabel: string;
  previousHours: number;
  diffHours: number;
}

// Everything that belongs to one day; `dateIso` says which one is on screen.
interface DayData {
  dateIso: string;
  activities: Activity[];
  routines: FixedRoutine[];
  feedbackNote: string;
}

interface WeekData {
  from: string;
  activityHours: Record<string, (number | null)[]>;
  productiveHoursByDay: number[];
  week: ComparisonStat;
  month: ComparisonStat;
}

function loadCollapsedCategoryIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(COLLAPSED_CATEGORIES_STORAGE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function sumLogHours(logs: ActivityLog[]): number {
  return Math.round(logs.reduce((total, log) => total + log.hours, 0) * 100) / 100;
}

function comparison(label: string, previousLabel: string, logs: ActivityLog[], previousLogs: ActivityLog[]): ComparisonStat {
  const hours = sumLogHours(logs);
  const previousHours = sumLogHours(previousLogs);
  return { label, previousLabel, hours, previousHours, diffHours: Math.round((hours - previousHours) * 100) / 100 };
}

// Mapa activityId -> horas por día de la semana en vista (índice 0 = sábado,
// mismo orden que `days`), a partir de los logs crudos de ese rango.
function buildWeekActivityHours(logs: ActivityLog[], days: DayChip[]): Record<string, (number | null)[]> {
  const byActivity: Record<string, (number | null)[]> = {};
  for (const log of logs) {
    const dayIndex = days.findIndex((day) => day.dateIso === log.logDate);
    if (dayIndex === -1) continue;
    if (!byActivity[log.activityId]) byActivity[log.activityId] = [...EMPTY_WEEK];
    byActivity[log.activityId]![dayIndex] = log.hours;
  }
  return byActivity;
}

function buildProductiveHoursByDay(logs: ActivityLog[], days: DayChip[]): number[] {
  const totals = [...ZERO_WEEK];
  for (const log of logs) {
    const dayIndex = days.findIndex((day) => day.dateIso === log.logDate);
    if (dayIndex === -1) continue;
    totals[dayIndex] = Math.round(((totals[dayIndex] ?? 0) + log.hours) * 100) / 100;
  }
  return totals;
}

// How an activity looks while its new times wait to be synchronized.
function withPendingTimes(activity: Activity, times: TimeRange[]): Activity {
  const todayTimes = [
    ...activity.todayTimes.filter((time) => time.source === 'routine'),
    ...times.map((time) => ({ ...time, source: 'manual' as const, routineName: null })),
  ];
  const todayHours = sumHours(todayTimes.map((time) => computeDurationHours(time.start, time.end, true)));
  return { ...activity, todayTimes, todayHours };
}

export function ActivitiesView() {
  const { accessToken } = useAuth();
  const confirm = useConfirm();
  const [tab, setTab] = useState<ActivitiesTab>('hoy');
  const [selectedDateIso, setSelectedDateIso] = useState(getTodayIso);
  const [todayIso, setTodayIso] = useState(getTodayIso);
  const isToday = selectedDateIso === todayIso;
  const weekDays = useMemo(() => getWeekDayChips(selectedDateIso), [selectedDateIso]);
  const weekFrom = weekDays[0]!.dateIso;
  const isCurrentWeek = weekFrom === getWeekStartIso(todayIso);

  // An app left open overnight must unlock the new day.
  useEffect(() => {
    const refreshToday = () => setTodayIso(getTodayIso());
    const timer = window.setInterval(refreshToday, 60_000);
    window.addEventListener('focus', refreshToday);
    document.addEventListener('visibilitychange', refreshToday);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshToday);
      document.removeEventListener('visibilitychange', refreshToday);
    };
  }, []);

  const [categories, setCategories] = useState<Category[] | null>(null);
  const [dayData, setDayData] = useState<DayData | null>(null);
  const [hasDayError, setDayError] = useState(false);
  const dayRequest = useRef(0);
  const hasCategories = useRef(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [collapsedCategoryIds, setCollapsedCategoryIds] = useState<Set<string>>(loadCollapsedCategoryIds);

  const [isRoutineModalOpen, setRoutineModalOpen] = useState(false);
  const [isCategoryModalOpen, setCategoryModalOpen] = useState(false);
  const [activityModalCategoryId, setActivityModalCategoryId] = useState<string | null>(null);

  const [suggestions, setSuggestions] = useState<ActivitySuggestion[]>([]);
  const [reviewingSuggestionId, setReviewingSuggestionId] = useState<string | null>(null);

  const [weekData, setWeekData] = useState<WeekData | null>(null);
  const [hasWeekError, setWeekError] = useState(false);
  const weekRequest = useRef(0);

  const [goals, setGoals] = useState<ActivityGoal[]>([]);
  const [canSetGoals, setCanSetGoals] = useState(false);
  const [hasGoalError, setGoalError] = useState(false);
  const [goalLogs, setGoalLogs] = useState<{ from: string; logs: ActivityLog[] } | null>(null);
  const [hasGoalLogError, setGoalLogError] = useState(false);
  const [goalActivityId, setGoalActivityId] = useState<string | null>(null);

  const activities = dayData?.activities ?? [];
  const routines = dayData?.routines ?? [];
  const hasGoals = goals.length > 0;

  // Reloads requested after a save. They go through the effects, so they use
  // the day selected when they run, not the one selected when the save started.
  const [dayReload, setDayReload] = useState(0);
  const [hoursVersion, setHoursVersion] = useState(0);
  const [goalLogsReload, setGoalLogsReload] = useState(0);
  const goalLogsRequest = useRef(0);

  // The stopwatch lives in the shell; hours it saves reload this screen.
  const { available: hasStopwatch, timer: runningTimer, savedVersion, start: startTimer } = useActivityTimer();
  const seenTimerVersion = useRef(savedVersion);
  useEffect(() => {
    if (seenTimerVersion.current === savedVersion) return;
    seenTimerVersion.current = savedVersion;
    setDayReload((count) => count + 1);
    setHoursVersion((count) => count + 1);
    setGoalLogsReload((count) => count + 1);
  }, [savedVersion]);

  const loadDay = useCallback(async () => {
    if (!accessToken) return;
    const request = ++dayRequest.current;
    setDayError(false);
    try {
      const [loadedCategories, loadedActivities, loadedRoutines, feedbackNote] = await Promise.all([
        hasCategories.current ? null : activitiesApi.listCategories(accessToken),
        activitiesApi.listActivities(accessToken, selectedDateIso),
        activitiesApi.listRoutines(accessToken, selectedDateIso),
        activitiesApi.getDailyFeedback(selectedDateIso, accessToken),
      ]);
      if (request !== dayRequest.current) return;
      if (loadedCategories) {
        hasCategories.current = true;
        setCategories(loadedCategories);
      }
      setDayData({ dateIso: selectedDateIso, activities: loadedActivities, routines: loadedRoutines, feedbackNote });
    } catch {
      if (request === dayRequest.current) setDayError(true);
    }
  }, [accessToken, selectedDateIso]);

  useEffect(() => {
    void loadDay();
  }, [loadDay, dayReload]);

  useEffect(() => {
    window.localStorage.setItem(COLLAPSED_CATEGORIES_STORAGE_KEY, JSON.stringify([...collapsedCategoryIds]));
  }, [collapsedCategoryIds]);

  const loadSuggestions = useCallback(async () => {
    try {
      setSuggestions(await activitySuggestionsApi.listPending(accessToken));
    } catch {
      // Sugerencias son un plus -- si falla, no debe tumbar el resto de la vista.
    }
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    loadSuggestions();
    // Recalcula en segundo plano sin bloquear nada ya renderizado (el
    // detector puede tardar con historiales grandes). Se relee siempre: además
    // de crear sugerencias nuevas, puede expirar las que quedaron viejas.
    activitySuggestionsApi
      .generate(accessToken)
      .then(() => loadSuggestions())
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const loadGoals = useCallback(async () => {
    if (!accessToken) return;
    setGoalError(false);
    try {
      const result = await activitiesApi.listGoals(accessToken);
      setCanSetGoals(result.available);
      setGoals(result.goals);
    } catch {
      setGoalError(true);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadGoals();
  }, [loadGoals]);

  // The week's hours are only needed here when some activity has a goal.
  const loadGoalLogs = useCallback(async () => {
    const request = ++goalLogsRequest.current;
    setGoalLogError(false);
    try {
      const logs = await activitiesApi.listActivityLogs(weekFrom, addDaysIso(weekFrom, 6), accessToken);
      if (request === goalLogsRequest.current) setGoalLogs({ from: weekFrom, logs });
    } catch {
      if (request === goalLogsRequest.current) setGoalLogError(true);
    }
  }, [accessToken, weekFrom]);

  useEffect(() => {
    if (accessToken && tab === 'hoy' && hasGoals) void loadGoalLogs();
  }, [accessToken, tab, hasGoals, loadGoalLogs, goalLogsReload]);

  const loadWeekTab = useCallback(async () => {
    const request = ++weekRequest.current;
    const today = getTodayIso();
    const weekTo = addDaysIso(weekFrom, 6);
    const thisMonth = getMonthRange(today);
    const lastMonth = getPreviousMonthRange(today);
    const isThisWeek = weekFrom === getWeekStartIso(today);
    setWeekError(false);

    try {
      const [weekLogs, previousWeekLogs, thisMonthLogs, lastMonthLogs] = await Promise.all([
        activitiesApi.listActivityLogs(weekFrom, weekTo, accessToken),
        activitiesApi.listActivityLogs(addDaysIso(weekFrom, -7), addDaysIso(weekTo, -7), accessToken),
        activitiesApi.listActivityLogs(thisMonth.from, thisMonth.to, accessToken),
        activitiesApi.listActivityLogs(lastMonth.from, lastMonth.to, accessToken),
      ]);
      if (request !== weekRequest.current) return;
      const days = getWeekDayChips(weekFrom);
      setWeekData({
        from: weekFrom,
        activityHours: buildWeekActivityHours(weekLogs, days),
        productiveHoursByDay: buildProductiveHoursByDay(weekLogs, days),
        week: isThisWeek
          ? comparison('Esta semana vs. anterior', 'Semana pasada', weekLogs, previousWeekLogs)
          : comparison('Semana elegida vs. anterior', 'Semana previa', weekLogs, previousWeekLogs),
        month: comparison('Este mes vs. mes anterior', 'Mes pasado', thisMonthLogs, lastMonthLogs),
      });
    } catch {
      if (request === weekRequest.current) setWeekError(true);
    }
  }, [accessToken, weekFrom]);

  useEffect(() => {
    if (accessToken && tab === 'semana') void loadWeekTab();
  }, [accessToken, tab, loadWeekTab]);

  const visibleWeekData = weekData?.from === weekFrom ? weekData : null;

  const weeklyActivities = useMemo(
    () =>
      (dayData?.activities ?? []).map((activity) => ({
        ...activity,
        weekHours: visibleWeekData?.activityHours[activity.id] ?? EMPTY_WEEK,
      })),
    [dayData, visibleWeekData],
  );

  const totalsByCategory = useMemo(() => {
    const totals: Record<string, number | null> = {};
    for (const category of categories ?? []) {
      const categoryActivities = weeklyActivities.filter((activity) => activity.categoryId === category.id);
      totals[category.id] = sumHours(categoryActivities.map((activity) => sumHours(activity.weekHours)));
    }
    return totals;
  }, [categories, weeklyActivities]);

  const goalByActivityId = useMemo(() => new Map(goals.map((goal) => [goal.activityId, goal])), [goals]);

  const goalViewByActivityId = useMemo(() => {
    const views = new Map<string, GoalView>();
    if (!dayData || goalLogs?.from !== weekFrom) return views;
    const hoursByActivity = buildWeekActivityHours(goalLogs.logs, weekDays);
    for (const activity of dayData.activities) {
      const goal = goalByActivityId.get(activity.id);
      if (!goal) continue;
      const days = weekDays.map((day, index) => ({
        dateIso: day.dateIso,
        // The day on screen is always fresher than the week's snapshot.
        hours: day.dateIso === dayData.dateIso ? activity.todayHours : (hoursByActivity[activity.id]?.[index] ?? null),
      }));
      const progress = computeGoalProgress(goal, days, todayIso);
      views.set(activity.id, {
        label: describeGoalProgress(progress, isRestDay(goal, dayData.dateIso)),
        percent: progress.percent,
      });
    }
    return views;
  }, [dayData, goalLogs, weekFrom, weekDays, goalByActivityId, todayIso]);

  // Runs a change. One queued while offline counts as saved (`value` is then
  // undefined, so `apply` updates the screen from what was sent).
  const save = async <T,>(action: () => Promise<T>, apply: (value: T | undefined) => void): Promise<boolean> => {
    try {
      const result = await attemptSave(action);
      apply(result.value);
      setNotice(result.queued ? OFFLINE_SAVE_NOTICE : null);
      return true;
    } catch {
      setNotice(FAILED_SAVE_NOTICE);
      return false;
    }
  };

  // A response that arrives after the user moved to another day is ignored.
  const updateDay = (dateIso: string, patch: (day: DayData) => DayData) =>
    setDayData((prev) => (prev && prev.dateIso === dateIso ? patch(prev) : prev));
  const updateShownDay = (patch: (day: DayData) => DayData) => setDayData((prev) => (prev ? patch(prev) : prev));

  const handleCreateRoutine = (name: string, type: RoutineType, linkedActivityId: string | null, isSleep: boolean) =>
    save(
      () => activitiesApi.createRoutine(name, type, accessToken, 'moon', linkedActivityId, isSleep),
      (created) => {
        if (created) updateShownDay((day) => ({ ...day, routines: [...day.routines, created] }));
        setRoutineModalOpen(false);
      },
    );

  const handleDeleteRoutine = async (id: string) => {
    const routine = routines.find((r) => r.id === id);
    const ok = await confirm(`Estás a punto de borrar la rutina "${routine?.name ?? ''}". ¿Estás seguro?`);
    if (!ok) return;
    await save(
      () => activitiesApi.deleteRoutine(id, accessToken),
      () => updateShownDay((day) => ({ ...day, routines: day.routines.filter((r) => r.id !== id) })),
    );
  };

  const handleSaveRoutineTimes = async (id: string, times: RoutineTimeRange[]) => {
    if (!dayData) return;
    const dateIso = dayData.dateIso;
    const linkedActivityId = routines.find((routine) => routine.id === id)?.linkedActivityId;
    await save(
      () => activitiesApi.putRoutineLog(id, dateIso, times, accessToken),
      (saved) => {
        updateDay(dateIso, (day) => ({
          ...day,
          routines: day.routines.map((routine) => (routine.id === id ? { ...routine, times: saved ?? times } : routine)),
        }));
        if (saved) setHoursVersion((count) => count + 1);
        // The linked activity's times changed on the server too.
        if (saved && linkedActivityId) {
          setDayReload((count) => count + 1);
          setGoalLogsReload((count) => count + 1);
        }
      },
    );
  };

  const handleUpdateRoutine = (id: string, changes: RoutineChanges) =>
    save(
      () => activitiesApi.updateRoutine(id, changes, accessToken),
      (updated) =>
        // La respuesta de PATCH no trae `times` (no es parte de lo que edita
        // este endpoint) -- se conserva el que ya estaba en el estado local.
        updateShownDay((day) => ({
          ...day,
          routines: day.routines.map((routine) =>
            routine.id === id
              ? {
                  ...routine,
                  ...(updated
                    ? {
                        name: updated.name,
                        icon: updated.icon,
                        type: updated.type,
                        linkedActivityId: updated.linkedActivityId,
                        isSleep: updated.isSleep,
                      }
                    : changes),
                }
              : routine,
          ),
        })),
    );

  // Keeps the week snapshot right once the user moves to another day.
  const setGoalLogHours = (activityId: string, dateIso: string, hours: number | null) =>
    setGoalLogs((prev) => {
      if (!prev) return prev;
      const others = prev.logs.filter((log) => log.activityId !== activityId || log.logDate !== dateIso);
      const added = hours === null ? [] : [{ id: `${activityId}:${dateIso}`, activityId, logDate: dateIso, hours, note: null }];
      return { ...prev, logs: [...others, ...added] };
    });

  const handleSaveActivityTimes = async (id: string, times: TimeRange[]) => {
    if (!dayData) return;
    const dateIso = dayData.dateIso;
    const current = activities.find((activity) => activity.id === id);
    await save(
      () => activitiesApi.putActivityLog(id, dateIso, times, accessToken),
      (saved) => {
        updateDay(dateIso, (day) => ({
          ...day,
          activities: day.activities.map((activity) => {
            if (activity.id !== id) return activity;
            return saved ? { ...activity, todayHours: saved.hours, todayTimes: saved.times } : withPendingTimes(activity, times);
          }),
        }));
        if (saved) {
          setGoalLogHours(id, dateIso, saved.hours);
          setHoursVersion((count) => count + 1);
        }
        else if (current) setGoalLogHours(id, dateIso, withPendingTimes(current, times).todayHours);
      },
    );
  };

  const handleCreateCategory = (name: string, color: string) =>
    save(
      () => activitiesApi.createCategory(name, color, accessToken),
      (created) => {
        if (created) setCategories((prev) => [...(prev ?? []), created]);
        setCategoryModalOpen(false);
      },
    );

  const handleCreateActivity = async (name: string) => {
    if (!activityModalCategoryId) return false;
    return save(
      () => activitiesApi.createActivity(activityModalCategoryId, name, accessToken),
      (created) => {
        if (created) updateShownDay((day) => ({ ...day, activities: [...day.activities, created] }));
        setActivityModalCategoryId(null);
      },
    );
  };

  const handleSaveFeedback = async (note: string) => {
    if (!dayData) return;
    const dateIso = dayData.dateIso;
    await save(
      () => activitiesApi.putDailyFeedback(dateIso, note, accessToken),
      (saved) => updateDay(dateIso, (day) => ({ ...day, feedbackNote: saved ?? note })),
    );
  };

  const handleDeleteCategory = async (categoryId: string) => {
    const category = categories?.find((c) => c.id === categoryId);
    const activityCount = activities.filter((activity) => activity.categoryId === categoryId).length;
    const warning =
      activityCount > 0
        ? `Estás a punto de borrar la categoría "${category?.name ?? ''}" y sus ${activityCount} actividad${activityCount === 1 ? '' : 'es'} (con todo su historial de horas). ¿Estás seguro?`
        : `Estás a punto de borrar la categoría "${category?.name ?? ''}". ¿Estás seguro?`;
    const ok = await confirm(warning);
    if (!ok) return;
    await save(
      () => activitiesApi.deleteCategory(categoryId, accessToken),
      () => {
        setCategories((prev) => (prev ?? []).filter((c) => c.id !== categoryId));
        updateShownDay((day) => ({ ...day, activities: day.activities.filter((a) => a.categoryId !== categoryId) }));
      },
    );
  };

  const handleDeleteActivity = async (activityId: string) => {
    const activity = activities.find((a) => a.id === activityId);
    const ok = await confirm(`Estás a punto de borrar la actividad "${activity?.name ?? ''}". ¿Estás seguro?`);
    if (!ok) return;
    await save(
      () => activitiesApi.deleteActivity(activityId, accessToken),
      () => updateShownDay((day) => ({ ...day, activities: day.activities.filter((a) => a.id !== activityId) })),
    );
  };

  const toggleCategoryCollapse = (categoryId: string) => {
    setCollapsedCategoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  };

  const handleMoveCategory = async (categoryId: string, direction: 'up' | 'down') => {
    const current = categories ?? [];
    const index = current.findIndex((category) => category.id === categoryId);
    const swapWith = direction === 'up' ? index - 1 : index + 1;
    if (index === -1 || swapWith < 0 || swapWith >= current.length) return;

    const reordered = [...current];
    [reordered[index], reordered[swapWith]] = [reordered[swapWith]!, reordered[index]!];
    setCategories(reordered);
    await save(
      () =>
        activitiesApi.reorderCategories(
          reordered.map((category) => category.id),
          accessToken,
        ),
      () => {},
    );
  };

  const handleMoveActivity = async (categoryId: string, activityId: string, direction: 'up' | 'down') => {
    const categoryActivities = activities.filter((activity) => activity.categoryId === categoryId);
    const index = categoryActivities.findIndex((activity) => activity.id === activityId);
    const swapWith = direction === 'up' ? index - 1 : index + 1;
    if (index === -1 || swapWith < 0 || swapWith >= categoryActivities.length) return;

    const reorderedCategoryActivities = [...categoryActivities];
    [reorderedCategoryActivities[index], reorderedCategoryActivities[swapWith]] = [
      reorderedCategoryActivities[swapWith]!,
      reorderedCategoryActivities[index]!,
    ];

    updateShownDay((day) => ({
      ...day,
      activities: [...day.activities.filter((a) => a.categoryId !== categoryId), ...reorderedCategoryActivities],
    }));

    await save(
      () =>
        activitiesApi.reorderActivities(
          categoryId,
          reorderedCategoryActivities.map((activity) => activity.id),
          accessToken,
        ),
      () => {},
    );
  };

  const handleSaveGoal = (activityId: string, weeklyHours: number | null, restDays: number[]) =>
    save(
      () => activitiesApi.putGoal(activityId, weeklyHours, restDays, accessToken),
      () => {
        setGoals((prev) => [
          ...prev.filter((goal) => goal.activityId !== activityId),
          ...(weeklyHours === null ? [] : [{ activityId, weeklyHours, restDays }]),
        ]);
        setGoalActivityId(null);
      },
    );

  const removeSuggestion = (id: string) => {
    setSuggestions((prev) => prev.filter((suggestion) => suggestion.id !== id));
    setReviewingSuggestionId((current) => (current === id ? null : current));
  };

  const handleDismissSuggestion = async (id: string) => {
    await save(
      () => activitySuggestionsApi.dismiss(id, accessToken),
      () => removeSuggestion(id),
    );
  };

  const acceptSuggestion = async (suggestion: ActivitySuggestion, finalValues: Record<string, unknown>) => {
    let isSynced = false;
    const accepted = await save(
      async () => {
        await activitySuggestionsApi.accept(suggestion.id, { finalValues }, accessToken);
        isSynced = true;
      },
      () => removeSuggestion(suggestion.id),
    );
    // create_routine/update_routine modifican rutinas reales -- hay que
    // refrescar para que el horario sugerido aparezca de inmediato.
    if (isSynced && (suggestion.suggestionType === 'create_routine' || suggestion.suggestionType === 'update_routine')) {
      setDayReload((count) => count + 1);
      setGoalLogsReload((count) => count + 1);
    }
    return accepted;
  };

  const handleAcceptSuggestion = async (finalValues: Record<string, unknown>) => {
    const suggestion = suggestions.find((item) => item.id === reviewingSuggestionId);
    if (!suggestion || !dayData) return false;
    const accepted = await acceptSuggestion(suggestion, finalValues);
    // An activity schedule suggestion only records feedback on the server, so
    // the reviewed times are saved here (never over existing ones).
    const { logDate, suggestedDays, suggestedStartTime, suggestedEndTime, additionalBlocks } = finalValues;
    if (
      accepted &&
      suggestion.suggestionType === 'suggest_schedule' &&
      suggestion.activityId &&
      logDate &&
      suggestedStartTime &&
      suggestedEndTime &&
      (suggestedDays as number[]).includes(new Date(`${dayData.dateIso}T00:00:00`).getDay())
    ) {
      await handleSaveActivityTimes(suggestion.activityId, [
        { start: suggestedStartTime as string, end: suggestedEndTime as string },
        ...((additionalBlocks as TimeRange[] | undefined) ?? []),
      ]);
    }
    return accepted;
  };

  const handleApplyRoutineSuggestion = async (suggestion: ActivitySuggestion) => {
    if (!dayData) return;
    await acceptSuggestion(suggestion, {
      suggestedDays: suggestion.suggestedDays,
      suggestedStartTime: suggestion.suggestedStartTime,
      suggestedEndTime: suggestion.suggestedEndTime,
      additionalBlocks: suggestion.additionalBlocks ?? [],
      logDate: dayData.dateIso,
    });
  };

  const activityNameById = new Map(activities.map((activity) => [activity.id, activity.name]));
  const categoryNameById = new Map((categories ?? []).map((category) => [category.id, category.name]));
  const routineNameById = new Map(routines.map((routine) => [routine.id, routine.name]));
  const suggestionsByActivityId = new Map<string, ActivitySuggestion>();
  const suggestionsByRoutineId = new Map<string, ActivitySuggestion>();
  for (const suggestion of suggestions) {
    if (suggestion.activityId) suggestionsByActivityId.set(suggestion.activityId, suggestion);
    if (suggestion.routineId) suggestionsByRoutineId.set(suggestion.routineId, suggestion);
  }
  const reviewingSuggestion = suggestions.find((suggestion) => suggestion.id === reviewingSuggestionId) ?? null;
  // Those the routine row does not offer itself are listed as banners.
  const bannerSuggestions = suggestions.filter((suggestion) => {
    const routine = routines.find((item) => item.id === suggestion.routineId);
    return !(routine && dayData && showsInlineSuggestion(routine, suggestion, dayData.dateIso));
  });
  const dayHasRecords = (suggestion: ActivitySuggestion): boolean =>
    suggestion.routineId
      ? (routines.find((routine) => routine.id === suggestion.routineId)?.times.length ?? 0) > 0
      : (activities.find((activity) => activity.id === suggestion.activityId)?.todayTimes.length ?? 0) > 0;

  // 'update_routine' no tiene activityId/categoryId (aplica a una rutina
  // fija ya existente) -- se muestra el nombre de la rutina como "actividad"
  // y "Rutina fija" como equivalente de categoría, para reusar el mismo
  // banner/editor sin bifurcar el componente por tipo de sugerencia.
  const suggestionPrimaryName = (suggestion: ActivitySuggestion): string =>
    (suggestion.activityId && activityNameById.get(suggestion.activityId)) ||
    (suggestion.routineId && routineNameById.get(suggestion.routineId)) ||
    'Actividad';
  const suggestionSecondaryName = (suggestion: ActivitySuggestion): string =>
    suggestion.routineId ? 'Rutina fija' : (suggestion.categoryId && categoryNameById.get(suggestion.categoryId)) || '';

  const activityModalCategory = categories?.find((category) => category.id === activityModalCategoryId);
  const goalActivity = activities.find((activity) => activity.id === goalActivityId);

  return (
    <div className={styles.page}>
      <ActivitiesHeader
        dateRangeLabel={formatDateRangeLabel(weekDays)}
        tab={tab}
        onTabChange={setTab}
        isToday={isToday}
        isCurrentWeek={isCurrentWeek}
        onPreviousWeek={() => setSelectedDateIso(shiftWeekIso(selectedDateIso, -1, todayIso))}
        onNextWeek={() => setSelectedDateIso(shiftWeekIso(selectedDateIso, 1, todayIso))}
        onToday={() => setSelectedDateIso(todayIso)}
      />

      {tab === 'hoy' && (
        <DayChipStrip days={weekDays} selectedDateIso={selectedDateIso} maxDateIso={todayIso} onSelect={setSelectedDateIso} />
      )}

      {hasDayError ? (
        <LoadError message="No se pudieron cargar tus actividades." onRetry={() => void loadDay()} />
      ) : !categories || !dayData ? (
        <p className={styles.cardNote}>Cargando…</p>
      ) : tab === 'hoy' ? (
        // Until the selected day arrives the previous one stays visible but
        // cannot be edited.
        <div style={{ display: 'contents' }} inert={dayData.dateIso !== selectedDateIso}>
          <DailyProductivityCard key={`productivity-${selectedDateIso}`} dateIso={selectedDateIso} version={hoursVersion} />

          {bannerSuggestions.map((suggestion) => (
            <SuggestionBanner
              key={suggestion.id}
              suggestion={suggestion}
              activityName={suggestionPrimaryName(suggestion)}
              categoryName={suggestionSecondaryName(suggestion)}
              onReview={() => setReviewingSuggestionId(suggestion.id)}
              onDismiss={() => void handleDismissSuggestion(suggestion.id)}
            />
          ))}

          <RoutineSection
            routines={routines}
            categories={categories}
            activities={activities}
            selectedDateIso={dayData.dateIso}
            isToday={dayData.dateIso === todayIso}
            onAddClick={() => setRoutineModalOpen(true)}
            onDelete={handleDeleteRoutine}
            onSaveTimes={handleSaveRoutineTimes}
            onUpdateRoutine={handleUpdateRoutine}
            suggestionsByRoutineId={suggestionsByRoutineId}
            onApplySuggestion={handleApplyRoutineSuggestion}
            onDismissSuggestion={handleDismissSuggestion}
            onReviewSuggestion={setReviewingSuggestionId}
          />

          {hasGoalError && <LoadError message="No se pudieron cargar las metas semanales." onRetry={() => void loadGoals()} />}
          {hasGoals && hasGoalLogError && (
            <LoadError message="No se pudo cargar el avance de tus metas." onRetry={() => void loadGoalLogs()} />
          )}

          {categories.length === 0 ? (
            <p className={styles.cardNote}>Todavía no tienes categorías. Crea la primera abajo.</p>
          ) : (
            categories.map((category, index) => (
              <CategorySection
                key={category.id}
                category={category}
                activities={activities.filter((activity) => activity.categoryId === category.id)}
                isCollapsed={collapsedCategoryIds.has(category.id)}
                onToggleCollapse={() => toggleCategoryCollapse(category.id)}
                onAddActivityClick={() => setActivityModalCategoryId(category.id)}
                canMoveCategoryUp={index > 0}
                canMoveCategoryDown={index < categories.length - 1}
                onMoveCategory={(direction) => handleMoveCategory(category.id, direction)}
                onMoveActivity={(activityId, direction) => handleMoveActivity(category.id, activityId, direction)}
                onSaveTimes={handleSaveActivityTimes}
                onDeleteCategory={() => handleDeleteCategory(category.id)}
                onDeleteActivity={handleDeleteActivity}
                suggestionsByActivityId={suggestionsByActivityId}
                dateIso={dayData.dateIso}
                isToday={dayData.dateIso === todayIso}
                goalViewByActivityId={goalViewByActivityId}
                canSetGoals={canSetGoals}
                onEditGoal={setGoalActivityId}
                onStartTimer={hasStopwatch && dayData.dateIso === todayIso ? startTimer : undefined}
                runningActivityId={runningTimer?.activityId}
              />
            ))
          )}

          <button
            type="button"
            className={styles.outlineButton}
            onClick={() => setCategoryModalOpen(true)}
            data-tour="activities-new-category-button"
          >
            + Nueva categoría
          </button>

          <DailyFeedbackSection key={`feedback-${dayData.dateIso}`} note={dayData.feedbackNote} onSave={handleSaveFeedback} />
        </div>
      ) : hasWeekError ? (
        <LoadError message="No se pudo cargar la semana." onRetry={() => void loadWeekTab()} />
      ) : !visibleWeekData ? (
        <p className={styles.cardNote}>Cargando…</p>
      ) : (
        <>
          <WeeklyTable
            days={weekDays}
            categories={categories}
            activities={weeklyActivities}
            productiveHoursByDay={visibleWeekData.productiveHoursByDay}
            goalByActivityId={goalByActivityId}
          />

          <WeeklyComparisonCards week={visibleWeekData.week} month={visibleWeekData.month} />

          <CategoryDistributionCard categories={categories} totalsByCategory={totalsByCategory} />
        </>
      )}

      {notice && (
        <div className={styles.saveNotice} role="status">
          <p className={styles.cardNote}>{notice}</p>
          <button type="button" className={styles.suggestionReviewButton} onClick={() => setNotice(null)}>
            Entendido
          </button>
        </div>
      )}

      {isRoutineModalOpen && (
        <NewRoutineModal
          categories={categories ?? []}
          activities={activities}
          onClose={() => setRoutineModalOpen(false)}
          onCreate={handleCreateRoutine}
        />
      )}
      {isCategoryModalOpen && (
        <NewCategoryModal onClose={() => setCategoryModalOpen(false)} onCreate={handleCreateCategory} />
      )}
      {activityModalCategory && (
        <NewActivityModal
          categoryName={activityModalCategory.name}
          onClose={() => setActivityModalCategoryId(null)}
          onCreate={handleCreateActivity}
        />
      )}
      {goalActivity && (
        <ActivityGoalModal
          activityName={goalActivity.name}
          goal={goalByActivityId.get(goalActivity.id) ?? null}
          onClose={() => setGoalActivityId(null)}
          onSave={(weeklyHours, restDays) => handleSaveGoal(goalActivity.id, weeklyHours, restDays)}
        />
      )}
      {reviewingSuggestion && dayData && (
        <SuggestionEditor
          suggestion={reviewingSuggestion}
          activityName={suggestionPrimaryName(reviewingSuggestion)}
          categoryName={suggestionSecondaryName(reviewingSuggestion)}
          selectedDateIso={dayData.dateIso}
          dayHasRecords={dayHasRecords(reviewingSuggestion)}
          onClose={() => setReviewingSuggestionId(null)}
          onAccept={handleAcceptSuggestion}
        />
      )}
    </div>
  );
}
