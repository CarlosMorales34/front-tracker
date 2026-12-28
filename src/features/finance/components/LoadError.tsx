import uiStyles from '../../../shared/components/ui/ui.module.css';
import styles from './finance.module.css';

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={uiStyles.card} role="alert">
      <p className={uiStyles.cardNote}>No se pudo cargar la información. Revisa tu conexión.</p>
      <button type="button" className={styles.linkButton} onClick={onRetry}>
        Reintentar
      </button>
    </div>
  );
}
