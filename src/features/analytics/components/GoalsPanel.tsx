import type { PersonalAnalyticsSummary } from '../types/analytics.types';
import { buildGoalRows } from '../utils/goals';
import { Panel } from './Panel';
import styles from './analytics.module.css';

export function GoalsPanel({ summary }: { summary: PersonalAnalyticsSummary }) {
  const rows = buildGoalRows(summary);
  if (!rows.length) return null;

  return (
    <Panel title="Metas de esta semana">
      <ul className={styles.goalList}>
        {rows.map((row) => (
          <li key={row.id}>
            <strong>{row.label}</strong>
            <span>{row.detail}</span>
            {row.percent !== null && <meter min={0} max={100} value={row.percent} aria-label={`Avance de ${row.label}`} />}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
