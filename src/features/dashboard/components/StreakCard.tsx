import Link from 'next/link';
import styles from './dashboard.module.css';

interface StreakCardProps {
  days: number;
  hasData: boolean;
}

export function StreakCard({ days, hasData }: StreakCardProps) {
  return (
    <Link href="/actividades" className={styles.card} data-tour="dashboard-streak">
      <p className={styles.cardLabel}>Racha activa</p>
      {hasData ? (
        <p className={styles.bigStat}>
          🔥 {days} <span className={styles.bigStatCaption}>días</span>
        </p>
      ) : (
        <p className={styles.cardNote}>
          Registra una actividad o un horario de rutina para empezar tu racha. Si se te pasó un día, agrégalo en
          Actividades.
        </p>
      )}
    </Link>
  );
}
