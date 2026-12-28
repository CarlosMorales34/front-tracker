import { ComponentType, useId, useState } from 'react';
import { AnalyticsTab, PersonalAnalyticsSummary } from '../types/analytics.types';
import { AnalyticsRange, RANGE_OPTIONS } from '../utils/range';
import { ActivitiesTab } from './ActivitiesTab';
import { BodyTab } from './BodyTab';
import { MoneyTab } from './MoneyTab';
import { SleepTab } from './SleepTab';
import { SummaryTab } from './SummaryTab';
import { Tabs, tabId, tabPanelId } from './Tabs';
import { TrainingTab } from './TrainingTab';
import { WorkTab } from './WorkTab';
import styles from './analytics.module.css';

interface AnalyticsViewProps {
  summary: PersonalAnalyticsSummary;
  range: AnalyticsRange;
  onRangeChange: (range: AnalyticsRange) => void;
  isLoading?: boolean;
}

type TabContent = ComponentType<{ summary: PersonalAnalyticsSummary; onOpenTab: (id: AnalyticsTab) => void }>;

const TABS: { id: AnalyticsTab; label: string; Content: TabContent }[] = [
  { id: 'summary', label: 'Resumen', Content: SummaryTab },
  { id: 'sleep', label: 'Sueño', Content: SleepTab },
  { id: 'work', label: 'Trabajo', Content: WorkTab },
  { id: 'training', label: 'Entreno', Content: TrainingTab },
  { id: 'body', label: 'Cuerpo', Content: BodyTab },
  { id: 'activities', label: 'Actividades', Content: ActivitiesTab },
  { id: 'money', label: 'Dinero', Content: MoneyTab },
];

export function AnalyticsView({ summary, range, onRangeChange, isLoading = false }: AnalyticsViewProps) {
  const [tab, setTab] = useState<AnalyticsTab>('summary');
  const idPrefix = useId();
  // No money (no finance module, or an older API) = no tab.
  const tabs = summary.money ? TABS : TABS.filter((item) => item.id !== 'money');
  const selected = tabs.some((item) => item.id === tab) ? tab : 'summary';

  // Opened from inside Resumen, whose button goes away: focus follows to the tab.
  const openTab = (id: AnalyticsTab) => {
    setTab(id);
    document.getElementById(tabId(idPrefix, id))?.focus();
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>BI personal</p>
          <h1 className={styles.title}>Tus hábitos</h1>
          <p className={styles.subtitle}>{summary.range.from} · {summary.range.to}<span role="status">{isLoading ? ' · Actualizando…' : ''}</span></p>
        </div>
        <div className={styles.segmentedControl} role="group" aria-label="Periodo">
          {RANGE_OPTIONS.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={range === key} data-active={range === key} onClick={() => onRangeChange(key)}>
              {label}
            </button>
          ))}
        </div>
      </header>

      <Tabs idPrefix={idPrefix} label="Secciones de analíticas" tabs={tabs} selected={selected} onSelect={setTab} />

      {tabs.map(({ id, Content }) => (
        <div key={id} className={styles.tabPanel} role="tabpanel" id={tabPanelId(idPrefix, id)} aria-labelledby={tabId(idPrefix, id)} aria-busy={isLoading} tabIndex={0} hidden={selected !== id}>
          {selected === id && <Content summary={summary} onOpenTab={openTab} />}
        </div>
      ))}
    </div>
  );
}
