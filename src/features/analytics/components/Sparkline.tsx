import type { FigureSeries } from '../utils/weekly';
import styles from './analytics.module.css';

const HEIGHT = 24;

// Decorative next to its figure: one bar per week, a gap where nothing was recorded.
export function Sparkline({ series }: { series: FigureSeries }) {
  const values = series.points.flatMap((point) => (point.value === null ? [] : [point.value]));
  if (!values.length) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);

  const height = (value: number) => {
    if (series.kind === 'total') return max ? Math.max(2, (value / max) * HEIGHT) : 2;
    return max === min ? HEIGHT * 0.65 : HEIGHT * (0.3 + (0.7 * (value - min)) / (max - min));
  };

  return (
    <svg className={styles.sparkline} viewBox={`0 0 ${series.points.length * 10} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {series.points.map((point, index) => point.value !== null && (
        <rect key={index} x={index * 10 + 1} y={HEIGHT - height(point.value)} width={8} height={height(point.value)} opacity={series.kind === 'total' && !point.complete ? 0.45 : 1} />
      ))}
    </svg>
  );
}
