import { KeyboardEvent, useRef } from 'react';
import { tabIndexForKey } from '../utils/keyboard';
import styles from './analytics.module.css';

interface TabsProps<Id extends string> {
  idPrefix: string;
  label: string;
  tabs: readonly { id: Id; label: string }[];
  selected: Id;
  onSelect: (id: Id) => void;
}

export const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
export const tabPanelId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

export function Tabs<Id extends string>({ idPrefix, label, tabs, selected, onSelect }: TabsProps<Id>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const next = tabIndexForKey(event.key, index, tabs.length);
    if (next === null) return;
    event.preventDefault();
    onSelect(tabs[next]!.id);
    buttons.current[next]?.focus();
  };

  return (
    <div className={styles.tabs} role="tablist" aria-label={label}>
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          ref={(node) => { buttons.current[index] = node; }}
          type="button"
          role="tab"
          id={tabId(idPrefix, tab.id)}
          aria-selected={selected === tab.id}
          aria-controls={tabPanelId(idPrefix, tab.id)}
          tabIndex={selected === tab.id ? 0 : -1}
          onClick={() => onSelect(tab.id)}
          onKeyDown={(event) => onKeyDown(event, index)}
        >{tab.label}</button>
      ))}
    </div>
  );
}
