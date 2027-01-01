import uiStyles from '../../../shared/components/ui/ui.module.css';
import styles from './finance.module.css';

interface NetWorthCardProps {
  netWorth: number;
  currencySymbol: string;
}

// The net worth is the liquidity. Available credit is not added (it is room to
// borrow, not own money) and debts are only tracked, not subtracted.
export function NetWorthCard({ netWorth, currencySymbol }: NetWorthCardProps) {
  return (
    <div className={styles.netWorthCard}>
      <p className={uiStyles.cardLabel} style={{ color: 'inherit', opacity: 0.85 }}>
        Patrimonio financiero neto
      </p>
      <p className={styles.netWorthValue}>
        {currencySymbol}
        {netWorth.toLocaleString('es-MX')}
      </p>
    </div>
  );
}
