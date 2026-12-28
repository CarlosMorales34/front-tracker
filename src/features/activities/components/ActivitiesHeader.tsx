import styles from './activities.module.css';
import { ActivitiesTab, HoySemanaToggle } from './HoySemanaToggle';

interface ActivitiesHeaderProps {
  dateRangeLabel: string;
  tab: ActivitiesTab;
  onTabChange: (tab: ActivitiesTab) => void;
  isToday: boolean;
  isCurrentWeek: boolean;
  onPreviousWeek: () => void;
  onNextWeek: () => void;
  onToday: () => void;
}

export function ActivitiesHeader({
  dateRangeLabel,
  tab,
  onTabChange,
  isToday,
  isCurrentWeek,
  onPreviousWeek,
  onNextWeek,
  onToday,
}: ActivitiesHeaderProps) {
  return (
    <div className={styles.pageHeader}>
      <div>
        <h1 className={styles.pageTitle}>Actividades diarias</h1>
        <div className={styles.weekNav}>
          <button type="button" className={styles.weekNavButton} onClick={onPreviousWeek} aria-label="Semana anterior">
            ‹
          </button>
          <p className={styles.pageSubtitle} aria-live="polite">{dateRangeLabel}</p>
          <button
            type="button"
            className={styles.weekNavButton}
            onClick={onNextWeek}
            disabled={isCurrentWeek}
            aria-label="Semana siguiente"
          >
            ›
          </button>
          {!isCurrentWeek && (
            <button type="button" className={styles.weekNavButton} onClick={onToday}>
              Hoy
            </button>
          )}
        </div>
      </div>
      <div data-tour="activities-toggle">
        <HoySemanaToggle value={tab} isToday={isToday} onChange={onTabChange} />
      </div>
    </div>
  );
}
