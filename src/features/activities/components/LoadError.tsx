import styles from './activities.module.css';

interface LoadErrorProps {
  message: string;
  onRetry: () => void;
}

export function LoadError({ message, onRetry }: LoadErrorProps) {
  return (
    <div className={styles.loadError} role="alert">
      <p className={styles.cardNote}>{message}</p>
      <button type="button" className={styles.suggestionReviewButton} onClick={onRetry}>
        Reintentar
      </button>
    </div>
  );
}
