import type { PersonalAnalyticsSummary } from '../types/analytics.types';
import { displayHours } from '../utils/format';
import { HabitGroup, MIN_GROUP_DATES, compareHabits } from '../utils/habits';
import { Panel } from './Panel';
import styles from './analytics.module.css';

const dates = (count: number) => `${count} ${count === 1 ? 'fecha' : 'fechas'}`;
const missingText = (group: HabitGroup) =>
  `${group.missing === 1 ? 'Falta' : 'Faltan'} ${dates(group.missing)} en «${group.label}» para comparar (mínimo ${MIN_GROUP_DATES}).`;

export function HabitComparisons({ summary }: { summary: PersonalAnalyticsSummary }) {
  const comparisons = compareHabits(summary.timeline);
  if (!comparisons.length) return null;

  return (
    <Panel title="Comparaciones entre hábitos" info="Solo cuentan las fechas del periodo con el dato comparado registrado. «Otros días» son las fechas sin entrenamiento registrado. El sueño de una fecha se compara con el trabajo de esa misma fecha.">
      <ul className={styles.habitList}>
        {comparisons.map((comparison) => (
          <li key={comparison.id}>
            <strong>{comparison.title}</strong>
            {comparison.groups.map((group) => (
              <div key={group.label}>
                <span>{group.label}<small>{dates(group.count)}</small></span>
                {group.averageHours !== null && <b>{displayHours(group.averageHours)}</b>}
              </div>
            ))}
            {comparison.groups.filter((group) => group.missing > 0).map((group) => <p key={group.label}>{missingText(group)}</p>)}
          </li>
        ))}
      </ul>
      <p className={styles.habitNote}>Son comparaciones de tus registros; no demuestran que una cosa cause la otra.</p>
    </Panel>
  );
}
