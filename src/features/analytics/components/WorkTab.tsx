import Link from 'next/link';
import type { PersonalAnalyticsSummary } from '../types/analytics.types';
import { displayHours } from '../utils/format';
import { Panel } from './Panel';
import styles from './analytics.module.css';

const PERIODS = { morning: 'Mañana', afternoon: 'Tarde', night: 'Noche' };

export function WorkTab({ summary }: { summary: PersonalAnalyticsSummary }) {
  const { work } = summary;

  return (
    <Panel title="Tu jornada de trabajo" action={<Link href="/actividades">Registrar</Link>} info="Medianas por grupo de inicio, con pausas entre bloques. Programación y Trabajo se cuentan juntos; las horas no miden ingresos ni rendimiento.">
      {work.hasData ? (
        <>
          <p className={styles.featureValue}>{displayHours(work.averageDayHours)} <span>por día registrado</span></p>
          <p className={styles.subtitle}>{work.multiBlockDays} de {work.days} días tienen varios bloques. {work.weekendDays} fechas de fin de semana con trabajo.</p>
          <dl className={styles.metrics}><div><dt>Primer inicio mediano</dt><dd>{work.medianStartTime}</dd></div><div><dt>Último fin mediano</dt><dd>{work.medianEndTime}</dd></div></dl>
          <div className={styles.blockList}>{work.blocks.map((block) => <div key={block.period}><strong>{PERIODS[block.period]}</strong><span>{block.startTime} · {block.endTime}</span><small>{block.samples} bloques</small></div>)}</div>
        </>
      ) : <p className={styles.dataMessage}>Sin bloques completos de trabajo en este periodo.</p>}
    </Panel>
  );
}
