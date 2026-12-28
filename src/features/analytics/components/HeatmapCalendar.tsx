import { KeyboardEvent, useId, useRef, useState } from 'react';
import { METRICS, MetricKey, TimelineDay, buildCalendarWeeks, dayLevel, describeDay, formatMetric, metricBounds, missingLabel } from '../utils/calendar';
import { calendarIndexForKey } from '../utils/keyboard';
import { Panel } from './Panel';
import styles from './analytics.module.css';

const COLUMNS = ['Sáb', 'Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie'];
// Noon keeps the calendar date in any timezone.
const formatDate = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00`).toLocaleDateString('es-MX', options);

export function HeatmapCalendar({ days, initialMetric = 'sleep' }: { days: TimelineDay[]; initialMetric?: MetricKey }) {
  const [metricKey, setMetricKey] = useState<MetricKey>(initialMetric);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const cells = useRef(new Map<string, HTMLButtonElement>());
  const hintId = useId();
  const metric = METRICS.find((item) => item.key === metricKey)!;
  const bounds = metricBounds(days, metric);
  const selectedDay = days.find((day) => day.date === selectedDate) ?? days.at(-1);
  const emptyLabel = missingLabel(metric, days);
  const hasRecordedWithoutValue = days.some((day) => dayLevel(metric, day, bounds) === 'recorded');

  const onKeyDown = (event: KeyboardEvent, date: string) => {
    const next = calendarIndexForKey(event.key, days.findIndex((day) => day.date === date), days.length);
    if (next === null) return;
    event.preventDefault();
    const target = days[next]!.date;
    setSelectedDate(target);
    cells.current.get(target)?.focus();
  };

  return (
    <Panel title="Registro diario" info="Sin registro no significa descanso ni cero actividad. Trabajo forma parte de las actividades; los totales de módulos no se suman. El color compara cada fecha con el valor más bajo y el más alto registrados en el periodo.">
      <div className={styles.metricSelector} role="group" aria-label="Medida del calendario">
        {METRICS.map((item) => (
          <button key={item.key} type="button" aria-pressed={metricKey === item.key} onClick={() => setMetricKey(item.key)}>{item.label}</button>
        ))}
      </div>
      <div className={styles.calendar} data-metric={metric.key} role="group" aria-label={`${metric.title} por fecha`} aria-describedby={hintId}>
        <p id={hintId} className={styles.srOnly}>Usa las flechas para moverte entre días.</p>
        <div className={styles.calendarRow} aria-hidden="true">{COLUMNS.map((column) => <span key={column} className={styles.calendarHead}>{column}</span>)}</div>
        {buildCalendarWeeks(days).map((week, weekIndex) => (
          <div key={weekIndex} className={styles.calendarRow}>
            {week.map((day, column) => {
              if (!day) return <span key={column} />;
              const dayOfMonth = Number(day.date.slice(8));
              return (
                <button
                  key={day.date}
                  ref={(node) => { if (node) cells.current.set(day.date, node); else cells.current.delete(day.date); }}
                  type="button"
                  className={styles.calendarDay}
                  data-level={dayLevel(metric, day, bounds)}
                  aria-label={`${formatDate(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${metric.value(day) === null ? describeDay(metric, day).toLowerCase() : describeDay(metric, day)}`}
                  aria-pressed={selectedDay?.date === day.date}
                  tabIndex={selectedDay?.date === day.date ? 0 : -1}
                  onClick={() => setSelectedDate(day.date)}
                  onKeyDown={(event) => onKeyDown(event, day.date)}
                >
                  {dayOfMonth}
                  {(dayOfMonth === 1 || day === days[0]) && <small>{formatDate(day.date, { month: 'short' })}</small>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className={styles.legend} data-metric={metric.key}>
        <strong>{metric.title}</strong>
        <span className={styles.legendItem}><i data-level="0" />{emptyLabel}</span>
        {hasRecordedWithoutValue && <span className={styles.legendItem}><i data-level="recorded" />{metric.missing}</span>}
        {bounds && (
          <span className={styles.legendItem}>
            {formatMetric(metric, bounds.min)}
            {[1, 2, 3, 4].map((level) => <i key={level} data-level={level} />)}
            {formatMetric(metric, bounds.max)}
          </span>
        )}
      </div>
      {selectedDay && (
        <div className={styles.dayDetail} aria-live="polite">
          <strong>{selectedDay.date}</strong>
          {METRICS.map((item) => <span key={item.key}>{item.label}: {describeDay(item, selectedDay)}</span>)}
        </div>
      )}
    </Panel>
  );
}
