import styles from './activities.module.css';

export type ActivitiesTab = 'hoy' | 'semana';

interface HoySemanaToggleProps {
  value: ActivitiesTab;
  // The day tab shows the selected day, which may not be today.
  isToday: boolean;
  onChange: (tab: ActivitiesTab) => void;
}

export function HoySemanaToggle({ value, isToday, onChange }: HoySemanaToggleProps) {
  return (
    <div className={styles.hoySemanaToggle}>
      <button type="button" data-selected={value === 'hoy'} onClick={() => onChange('hoy')}>
        {isToday ? 'Hoy' : 'Día'}
      </button>
      <button type="button" data-selected={value === 'semana'} onClick={() => onChange('semana')}>
        Semana
      </button>
    </div>
  );
}
