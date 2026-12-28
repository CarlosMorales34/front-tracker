import Link from 'next/link';
import type { AnalyticsTab, PersonalAnalyticsSummary } from '../types/analytics.types';
import { buildChanges } from '../utils/changes';
import { Panel } from './Panel';
import styles from './analytics.module.css';

const TAB_NAMES: Partial<Record<AnalyticsTab, string>> = { sleep: 'Sueño', work: 'Trabajo', training: 'Entreno', activities: 'Actividades' };

export function PeriodChanges({ summary, onOpenTab }: { summary: PersonalAnalyticsSummary; onOpenTab: (id: AnalyticsTab) => void }) {
  const changes = buildChanges(summary);
  if (!changes.length) return null;

  return (
    <Panel title={`Cambios frente a los ${summary.range.days} días anteriores`}>
      <ul className={styles.changeList}>
        {changes.map((change) => (
          <li key={change.id} data-comparable={change.comparable}>
            <span>{change.text}</span>
            {change.comparable
              ? <button type="button" className={styles.changeAction} onClick={() => onOpenTab(change.tab)}>Ver {TAB_NAMES[change.tab]}</button>
              : <Link href={change.register}>Registrar</Link>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
