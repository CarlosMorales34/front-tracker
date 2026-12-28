import uiStyles from '../../../shared/components/ui/ui.module.css';
import type { ExerciseRecords } from '../types/workout.types';
import { describeRecords } from '../utils/records';
import styles from './training.module.css';

// Collapsed by default: the list grows with every exercise.
export function RecordsSection({ records }: { records: ExerciseRecords[] }) {
  if (records.length === 0) return null;
  return (
    <details className={`${uiStyles.card} ${styles.recordsCard}`}>
      <summary className={uiStyles.cardLabel}>Récords personales ({records.length})</summary>
      {records.map((record) => (
        <div key={record.exerciseId ?? record.name} className={styles.recordRow}>
          <strong>{record.name}</strong>
          {describeRecords(record).map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
      ))}
    </details>
  );
}
