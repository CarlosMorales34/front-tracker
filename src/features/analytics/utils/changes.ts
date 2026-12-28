import type { AnalyticsTab, PersonalAnalyticsSummary } from '../types/analytics.types';

export interface PeriodChange {
  id: 'training' | 'sleep' | 'work' | 'activities';
  text: string;
  tab: AnalyticsTab;
  register: string;
  comparable: boolean;
}

export interface FigureChange {
  arrow: '▲' | '▼' | '=';
  text: string;
}

export type FigureKey = 'sleep' | 'work' | 'activities' | 'training' | 'body';

const round = (value: number) => Math.round(value * 100) / 100;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function buildChanges(summary: PersonalAnalyticsSummary): PeriodChange[] {
  const { comparison, training } = summary;
  const { minSamples, trainingDaysChange } = comparison;
  if (minSamples === undefined) return [];

  const tooFew = (label: string) => `${label}: faltan registros para comparar (mínimo ${minSamples} fechas en cada periodo).`;
  const byMinutes = (change: number, same: string, different: (amount: string) => string) => {
    const minutes = Math.round(change * 60);
    return minutes ? different(`${duration(Math.abs(minutes))} ${minutes < 0 ? 'menos' : 'más'}`) : same;
  };
  const item = (id: PeriodChange['id'], register: string, text: string | null, fallback: string): PeriodChange =>
    ({ id, tab: id, register, text: text ?? fallback, comparable: text !== null });
  const { sleepChangeHours, workChangeHours, activityChangeHours } = comparison;

  return [
    item('training', '/salud/entrenamientos', trainingDaysChange == null ? null
      : `Entrenaste ${plural(training.activeDays, 'día', 'días')}, ${trainingDaysChange ? `${Math.abs(trainingDaysChange)} ${trainingDaysChange < 0 ? 'menos' : 'más'}` : 'igual que antes'}`,
    'Entreno: faltan registros en alguno de los dos periodos para comparar.'),
    item('sleep', '/actividades', sleepChangeHours == null ? null
      : byMinutes(sleepChangeHours, 'Dormiste lo mismo por noche', (amount) => `Dormiste ${amount} por noche`), tooFew('Sueño')),
    item('work', '/actividades', workChangeHours == null ? null
      : byMinutes(workChangeHours, 'Trabajaste lo mismo por día registrado', (amount) => `Trabajaste ${amount} por día registrado`), tooFew('Trabajo')),
    item('activities', '/actividades', activityChangeHours == null ? null
      : byMinutes(activityChangeHours, 'Dedicaste lo mismo a tus actividades por día registrado', (amount) => `Dedicaste ${amount} a tus actividades por día registrado`), tooFew('Actividades')),
  ];
}

// Per figure: null when the periods cannot be compared, undefined when the API does not say.
export function figureChanges(summary: PersonalAnalyticsSummary): Record<FigureKey, FigureChange | null | undefined> {
  const { comparison } = summary;
  const change = (value: number | null | undefined, describe: (amount: number, direction: string) => string): FigureChange | null | undefined => {
    if (value === null || value === undefined) return value;
    if (!value) return { arrow: '=', text: 'igual que antes' };
    return { arrow: value < 0 ? '▼' : '▲', text: describe(Math.abs(value), value < 0 ? 'menos' : 'más') };
  };
  const minutes = (hours: number | null | undefined) => (hours == null ? hours : Math.round(hours * 60));

  return {
    sleep: change(minutes(comparison.sleepChangeHours), (amount, direction) => `${duration(amount)} ${direction} por noche`),
    work: change(minutes(comparison.workChangeHours), (amount, direction) => `${duration(amount)} ${direction} por día`),
    activities: change(minutes(comparison.activityChangeHours), (amount, direction) => `${duration(amount)} ${direction} por día`),
    training: change(comparison.trainingDaysChange, (amount, direction) => `${plural(amount, 'día', 'días')} ${direction}`),
    body: change(comparison.weightChangeKg, (amount, direction) => `${round(amount)} kg ${direction}`),
  };
}
