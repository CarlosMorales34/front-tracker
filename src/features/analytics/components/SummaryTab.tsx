import type { AnalyticsTab, PersonalAnalyticsSummary } from '../types/analytics.types';
import { FigureChange, FigureKey, figureChanges } from '../utils/changes';
import { displayHours } from '../utils/format';
import { FigureSeries, figureSeries } from '../utils/weekly';
import { GoalsPanel } from './GoalsPanel';
import { HabitComparisons } from './HabitComparisons';
import { HeatmapCalendar } from './HeatmapCalendar';
import { Panel } from './Panel';
import { PeriodChanges } from './PeriodChanges';
import { Sparkline } from './Sparkline';
import styles from './analytics.module.css';

export function SummaryTab({ summary, onOpenTab }: { summary: PersonalAnalyticsSummary; onOpenTab: (id: AnalyticsTab) => void }) {
  const observations = summary.insights.filter((insight) => insight.area !== 'data-quality');
  const changes = figureChanges(summary);
  const series = figureSeries(summary.timeline);
  const figure = (key: FigureKey) => ({ figure: key, change: changes[key], series: series[key], onOpen: () => onOpenTab(key) });

  return (
    <>
      <PeriodChanges summary={summary} onOpenTab={onOpenTab} />

      <section className={styles.kpiGrid} aria-label="Resumen del periodo">
        <Kpi {...figure('sleep')} label="Sueño principal" value={displayHours(summary.sleep.averageHours)} note={`${summary.sleep.days}/${summary.range.days} fechas registradas`} />
        <Kpi {...figure('work')} label="Trabajo registrado" value={summary.work.hasData ? `${summary.work.totalHours.toFixed(1)} h` : 'Sin registro'} note={`${summary.work.days} días · ${summary.work.samples} bloques`} />
        <Kpi {...figure('activities')} label="Horas etiquetadas" value={`${summary.activities.totalHours.toFixed(1)} h`} note="Incluyen trabajo en su categoría" />
        <Kpi {...figure('training')} label="Días de entrenamiento" value={`${summary.training.activeDays}`} note={`${summary.training.sessions} sesiones · ${summary.training.sessionsPerWeek}/semana`} />
        <Kpi {...figure('body')} label="Último peso" value={summary.body.currentWeightKg === null ? 'Sin registro' : `${summary.body.currentWeightKg} kg`} note={summary.body.measurementAgeDays === null ? 'Sin mediciones en el periodo' : `Hace ${summary.body.measurementAgeDays} días`} />
      </section>

      <GoalsPanel summary={summary} />

      <HabitComparisons summary={summary} />

      <HeatmapCalendar days={summary.timeline} />

      <Panel title="Lo que muestran tus registros" action={<span className={styles.panelNote}>{observations.length} observaciones</span>}>
        <div className={styles.insightList}>
          {observations.map((insight) => <article key={insight.id} className={styles.insight} data-severity={insight.severity}><span>{areaLabel(insight.area)}</span><strong>{insight.title}</strong><p>{insight.detail}</p></article>)}
          {!summary.insights.length && <p className={styles.dataMessage}>Todavía no hay datos para comparar tus hábitos en este periodo.</p>}
        </div>
      </Panel>

      {summary.dataQuality.warnings.length > 0 && (
        <Panel title="Datos por revisar">
          <div className={styles.insightList}>{summary.dataQuality.warnings.map((warning) => <article key={warning.id} className={styles.insight}><span>Registros</span><strong>{warning.title}</strong><p>{warning.detail}</p></article>)}</div>
        </Panel>
      )}
    </>
  );
}

interface KpiProps {
  figure: FigureKey;
  label: string;
  value: string;
  note: string;
  change: FigureChange | null | undefined;
  series: FigureSeries;
  onOpen: () => void;
}

function Kpi({ figure, label, value, note, change, series, onOpen }: KpiProps) {
  return (
    <button type="button" className={styles.kpi} data-figure={figure} onClick={onOpen}>
      <span>{label}</span>
      <strong>{value}</strong>
      <em>{note}</em>
      {change !== undefined && (
        <span className={styles.kpiChange}>
          {change ? <><i aria-hidden="true">{change.arrow}</i> {change.text}</> : 'Sin comparación'}
        </span>
      )}
      <Sparkline series={series} />
    </button>
  );
}

function areaLabel(area: string): string {
  return ({ sleep: 'Sueño', work: 'Trabajo', activities: 'Actividades', training: 'Entreno', body: 'Peso', 'data-quality': 'Registros' } as Record<string, string>)[area] ?? area;
}
