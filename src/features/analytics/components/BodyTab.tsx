import Link from 'next/link';
import type { PersonalAnalyticsSummary } from '../types/analytics.types';
import { Panel } from './Panel';
import styles from './analytics.module.css';

export function BodyTab({ summary }: { summary: PersonalAnalyticsSummary }) {
  const { body } = summary;

  return (
    <Panel title="Peso" action={<Link href="/salud/progreso">Registrar</Link>}>
      <p className={styles.featureValue}>{body.currentWeightKg === null ? 'Sin registro' : `${body.currentWeightKg} kg`} <span>último peso</span></p>
      <p className={styles.subtitle}>{body.measurementAgeDays === null ? 'Sin mediciones en el periodo' : `Hace ${body.measurementAgeDays} días`}</p>
      <div className={styles.insightList}>
        {summary.insights.filter((insight) => insight.area === 'body').map((insight) => <article key={insight.id} className={styles.insight} data-severity={insight.severity}><span>Peso</span><strong>{insight.title}</strong><p>{insight.detail}</p></article>)}
      </div>
    </Panel>
  );
}
