import type { PersonalAnalyticsSummary } from '../types/analytics.types';
import { Panel } from './Panel';
import styles from './analytics.module.css';

type Activity = PersonalAnalyticsSummary['activities']['categories'][number]['activities'][number];

export function ActivitiesTab({ summary }: { summary: PersonalAnalyticsSummary }) {
  return (
    <Panel title="Categorías y actividades">
      <div className={styles.categoryList}>
        {summary.activities.categories.map((category) => {
          const recorded = category.activities.filter((activity) => activity.totalHours > 0);
          const empty = category.activities.filter((activity) => activity.totalHours <= 0);
          return (
            <article key={category.categoryId} className={styles.categoryBlock}>
              <div className={styles.categoryRow}><div><strong>{category.name}</strong><span>{category.totalHours} h · {category.activeDays} días activos</span></div><div className={styles.categoryBar}><span style={{ transform: `scaleX(${category.sharePercent / 100})`, background: category.color }} /></div><em>{category.sharePercent}%</em></div>
              {category.dataMessage && <p className={styles.dataMessage}>{category.dataMessage}</p>}
              <div className={styles.activityList}>{recorded.map((activity) => <ActivityRow key={activity.activityId} activity={activity} />)}</div>
              {empty.length > 0 && <details className={styles.missingActivities}><summary>{empty.length} actividades sin registros en el periodo</summary><div className={styles.activityList}>{empty.map((activity) => <ActivityRow key={activity.activityId} activity={activity} />)}</div></details>}
            </article>
          );
        })}
      </div>
    </Panel>
  );
}

function ActivityRow({ activity }: { activity: Activity }) {
  return <div className={styles.activityRow} data-low-signal={!activity.hasEnoughData}><div><strong>{activity.name}</strong><span>{activity.totalHours} h · {activity.activeDays} días · {activity.sharePercent}% de la categoría</span></div><em>{activity.dataMessage ?? `${activity.avgHoursPerActiveDay} h/día activo`}</em></div>;
}
