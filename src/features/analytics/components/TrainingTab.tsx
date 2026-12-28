import Link from 'next/link';
import type { PersonalAnalyticsSummary } from '../types/analytics.types';
import { Panel } from './Panel';
import styles from './analytics.module.css';

export function TrainingTab({ summary }: { summary: PersonalAnalyticsSummary }) {
  return (
    <>
      <Panel title="Entrenamiento por semana" action={<Link href="/salud/entrenamientos">Registrar</Link>}>
        <div className={styles.weekList}>{summary.training.weeklyDays.map((week) => <div key={week.week}><span>Desde {week.week}{!week.complete && <small>Periodo parcial</small>}</span><strong>{week.days} {week.days === 1 ? 'día' : 'días'}</strong><meter min={0} max={7} value={week.days} aria-label={`Días de entrenamiento desde ${week.week}`} /></div>)}</div>
      </Panel>
      <MuscleSets summary={summary} />
    </>
  );
}

function MuscleSets({ summary }: { summary: PersonalAnalyticsSummary }) {
  const weeks = summary.training.muscleSets;
  if (!weeks) return null;
  const max = Math.max(1, ...weeks.flatMap((week) => week.groups.map((group) => group.sets)));

  return (
    <Panel title="Series por grupo muscular" info="Cada serie cuenta en el grupo que hoy tiene su ejercicio. Se elige en Entrenamientos, en Catálogo de ejercicios.">
      {weeks.length === 0 && <p className={styles.dataMessage}>Sin series registradas en el periodo.</p>}
      {weeks.map((week) => (
        <section key={week.week} className={styles.muscleWeek}>
          <h3>Desde {week.week}{!week.complete && <small>Periodo parcial</small>}</h3>
          <div className={styles.weekList}>
            {week.groups.map(({ group, sets }) => (
              <div key={group ?? 'none'}>
                <span>{group ?? 'Sin clasificar'}{group === null && <> · <Link href="/salud/entrenamientos">Clasificar</Link></>}</span>
                <strong>{sets} {sets === 1 ? 'serie' : 'series'}</strong>
                <meter min={0} max={max} value={sets} aria-label={`Series de ${group ?? 'ejercicios sin clasificar'} desde ${week.week}`} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </Panel>
  );
}
