import { ReactNode, useId, useState } from 'react';
import styles from './analytics.module.css';

interface PanelProps {
  title: string;
  // Explanation of how the figures are read, shown on demand.
  info?: string;
  action?: ReactNode;
  children: ReactNode;
}

export function Panel({ title, info, action, children }: PanelProps) {
  const [isInfoOpen, setInfoOpen] = useState(false);
  const infoId = useId();

  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelHeading}>
          <h2 className={styles.panelTitle}>{title}</h2>
          {info && (
            <button type="button" className={styles.infoButton} aria-label={`Información sobre ${title}`} aria-expanded={isInfoOpen} aria-controls={infoId} onClick={() => setInfoOpen(!isInfoOpen)}>
              <span aria-hidden="true">i</span>
            </button>
          )}
        </div>
        {action}
      </div>
      {info && <p id={infoId} className={styles.infoNote} hidden={!isInfoOpen}>{info}</p>}
      {children}
    </section>
  );
}
