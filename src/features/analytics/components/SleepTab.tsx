import Link from 'next/link';
import type { PersonalAnalyticsSummary } from '../types/analytics.types';
import { saturdayFirst } from '../utils/calendar';
import { displayHours } from '../utils/format';
import { Panel } from './Panel';
import styles from './analytics.module.css';

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function SleepTab({ summary }: { summary: PersonalAnalyticsSummary }) {
  const { sleep, comparison } = summary;
  const changeMinutes = comparison.sleepChangeHours === null ? null : Math.round(comparison.sleepChangeHours * 60);

  return (
    <>
      <Panel title="Sueño y regularidad" action={<Link href="/actividades">Registrar</Link>} info="Principal: el bloque más largo de cada fecha registrada. Los bloques secundarios se muestran por separado; la duración no mide la calidad del descanso.">
        {sleep.hasData ? (
          <>
            <p className={styles.featureValue}>{displayHours(sleep.averageHours)} <span>por bloque principal</span></p>
            <p className={styles.subtitle}>{changeMinutes === null ? `Todavía no hay al menos ${comparison.minSamples ?? 7} fechas en ambos periodos para comparar.` : `${Math.abs(changeMinutes)} minutos ${changeMinutes < 0 ? 'menos' : 'más'} que en el periodo anterior.`}</p>
            <p className={styles.dataMessage}>Comparación: {comparison.from} · {comparison.to}; {comparison.sleepDays} fechas registradas.</p>
            {comparison.bedtimeDispersionChangeMinutes !== null && <p className={styles.subtitle}>{Math.abs(comparison.bedtimeDispersionChangeMinutes)} minutos {comparison.bedtimeDispersionChangeMinutes < 0 ? 'menos' : 'más'} de variación al comenzar que en el periodo anterior.</p>}
            <dl className={styles.metrics}>
              <div><dt>Inicio mediano</dt><dd>{sleep.medianBedtime ?? 'Sin registro'}</dd></div>
              <div><dt>Fin mediano</dt><dd>{sleep.medianWakeTime ?? 'Sin registro'}</dd></div>
              <div><dt>Variación al comenzar</dt><dd>{sleep.bedtimeDispersionMinutes ?? '—'} min</dd></div>
              <div><dt>Bloques secundarios</dt><dd>{sleep.secondarySamples} · {sleep.secondaryHours} h</dd></div>
            </dl>
          </>
        ) : <p className={styles.dataMessage}>Sin bloques completos de sueño en este periodo.</p>}
      </Panel>

      <Panel title="Sueño por día de la semana">
        <div className={styles.weekdayGrid}>{saturdayFirst(sleep.weekdayAverages).map((day) => <div key={day.weekday} className={styles.weekdayCell}><span>{WEEKDAYS[day.weekday]}</span><strong>{day.averageHours} h</strong><em>{day.samples} fechas</em></div>)}</div>
        {!sleep.weekdayAverages.length && <p className={styles.dataMessage}>Sin bloques completos de sueño en este periodo.</p>}
      </Panel>
    </>
  );
}
