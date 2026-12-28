import Link from 'next/link';
import { formatMonthLabel } from '../../expenses/utils/charts';
import type { MoneyMonth, PersonalAnalyticsSummary } from '../types/analytics.types';
import { categoryRows, formatMoney, monthBalance } from '../utils/money';
import { Panel } from './Panel';
import styles from './analytics.module.css';

export function MoneyTab({ summary }: { summary: PersonalAnalyticsSummary }) {
  const { money } = summary;
  if (!money) return null;

  const format = (value: number) => formatMoney(value, money.currency);
  const months = [money.month, money.previous];
  const maxFlow = Math.max(1, ...months.flatMap((month) => [month.mixedCurrency ? 0 : month.income, month.expense]));
  const rows = categoryRows(money);
  const maxRow = Math.max(1, ...rows.map((row) => row.current ?? 0));

  return (
    <>
      <Panel title="Entradas y salidas" action={<Link href="/gastos">Ver Gastos</Link>} info="Ingresos y gastos del mes como en Gastos: los diarios más los programados, aunque todavía no se hayan cobrado. No incluye intereses de deuda. Siempre es el mes en curso contra el anterior, sin importar el periodo elegido.">
        {months.map((month) => <MonthFlow key={month.month} month={month} format={format} max={maxFlow} />)}
      </Panel>

      <Panel title="Gasto por categoría">
        {rows.length === 0 && <p className={styles.dataMessage}>Sin gastos registrados en estos dos meses.</p>}
        <div className={styles.weekList}>
          {rows.map((row) => (
            <div key={row.key}>
              <span>{row.name}</span>
              <strong>{row.current === null ? 'Sin gasto' : format(row.current)}</strong>
              {row.current !== null && <meter min={0} max={maxRow} value={row.current} aria-label={`Gasto en ${row.name} este mes`} />}
              <small>{`Mes anterior: ${row.previous === null ? 'sin gasto' : format(row.previous)}`}</small>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}

function MonthFlow({ month, format, max }: { month: MoneyMonth; format: (value: number) => string; max: number }) {
  const label = formatMonthLabel(month.month);
  const balance = monthBalance(month);
  const income = month.mixedCurrency ? null : month.hasIncome ? month.income : null;
  const incomeText = month.mixedCurrency ? 'No calculable' : month.hasIncome ? format(month.income) : 'Sin ingresos registrados';

  return (
    <section className={styles.moneyMonth}>
      <h3>{label}</h3>
      <div className={styles.weekList}>
        <div>
          <span>Entró</span>
          <strong>{incomeText}</strong>
          {income !== null && <meter min={0} max={max} value={income} aria-label={`Ingresos de ${label}`} />}
        </div>
        <div>
          <span>Salió</span>
          <strong>{month.expense > 0 ? format(month.expense) : 'Sin gastos registrados'}</strong>
          {month.expense > 0 && <meter min={0} max={max} value={month.expense} aria-label={`Gastos de ${label}`} />}
        </div>
      </div>
      {month.mixedCurrency && <p className={styles.dataMessage}>Hay ingresos en otra moneda: no se comparan con los gastos.</p>}
      {balance !== null && <p className={styles.dataMessage}>{balanceText(balance, format)}</p>}
    </section>
  );
}

function balanceText(balance: number, format: (value: number) => string): string {
  if (!balance) return 'Salió lo mismo que entró';
  return balance > 0 ? `Entró ${format(balance)} más de lo que salió` : `Salió ${format(-balance)} más de lo que entró`;
}
