'use client';

import { TrashIcon } from '../../../shared/components/icons/icons';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { getTodayIso } from '../../../shared/lib/week';
import { CardInstallment, CreditCard, UpdateCreditCardInput } from '../types/finance.types';
import { nextMonthlyDate } from '../utils/cards';
import { formatMoney } from '../utils/outlook';
import styles from './finance.module.css';

interface CreditCardRowProps {
  card: CreditCard;
  currencySymbol: string;
  // null = purchases in months are not available (server or connection).
  purchases: CardInstallment[] | null;
  onSave: (changes: UpdateCreditCardInput) => void;
  onDelete: () => void;
  onAddPurchase: () => void;
  onPay: (purchase: CardInstallment, adjustBalances: boolean) => void;
  onDeletePurchase: (purchase: CardInstallment) => void;
}

const formatDate = (dateIso: string) =>
  new Date(`${dateIso}T00:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

const isDay = (value: number) => Number.isInteger(value) && value >= 1 && value <= 31;

export function CreditCardRow({
  card,
  currencySymbol,
  purchases,
  onSave,
  onDelete,
  onAddPurchase,
  onPay,
  onDeletePurchase,
}: CreditCardRowProps) {
  const today = getTodayIso();
  const cutOffDay = card.cutOffDay ?? null;
  const money = (value: number) => formatMoney(value, currencySymbol);

  return (
    <div className={styles.creditCardRow}>
      <div className={styles.creditCardTopRow}>
        <input
          className={uiStyles.editableRowName}
          type="text"
          defaultValue={card.name}
          onBlur={(event) => {
            const value = event.target.value.trim();
            if (value && value !== card.name) onSave({ name: value });
          }}
        />
        <span className={styles.dayOfMonthWrap}>
          Corte
          <input
            key={cutOffDay ?? 'none'}
            className={styles.dayOfMonthInput}
            type="number"
            min={1}
            max={31}
            step={1}
            defaultValue={cutOffDay ?? ''}
            placeholder="--"
            aria-label={`Día de corte de ${card.name}`}
            onBlur={(event) => {
              const value = event.target.value === '' ? null : Number(event.target.value);
              if (value !== cutOffDay && (value === null || isDay(value))) onSave({ cutOffDay: value });
            }}
          />
        </span>
        <span className={styles.dayOfMonthWrap}>
          Pago
          <input
            className={styles.dayOfMonthInput}
            type="number"
            min={1}
            max={31}
            step={1}
            defaultValue={card.dueDay}
            aria-label={`Día límite de pago de ${card.name}`}
            onBlur={(event) => {
              const value = Number(event.target.value);
              if (isDay(value) && value !== card.dueDay) onSave({ dueDay: value });
            }}
          />
        </span>
        <button type="button" className={uiStyles.iconInlineButton} onClick={onDelete} aria-label={`Eliminar ${card.name}`}>
          <TrashIcon width={13} height={13} />
        </button>
      </div>
      <p className={styles.cardDates}>
        {cutOffDay === null
          ? 'Captura el día de corte para ver la próxima fecha'
          : `Próximo corte: ${formatDate(nextMonthlyDate(cutOffDay, today))}`}
        {' · '}Próximo pago: {formatDate(nextMonthlyDate(card.dueDay, today))}
      </p>
      <div className={styles.creditCardBottomRow}>
        <label className={styles.creditCardField}>
          Línea
          <input
            className={uiStyles.editableRowAmount}
            type="number"
            step="0.01"
            defaultValue={card.creditLimit}
            onBlur={(event) => {
              const value = Number(event.target.value);
              if (Number.isFinite(value) && value > 0 && value !== card.creditLimit) onSave({ creditLimit: value });
            }}
          />
        </label>
        <label className={styles.creditCardField}>
          Por pagar
          <input
            // Installments change it too: remount with the new figure.
            key={card.amountOwed}
            className={uiStyles.editableRowAmount}
            type="number"
            step="0.01"
            defaultValue={card.amountOwed}
            onBlur={(event) => {
              const value = Number(event.target.value);
              if (Number.isFinite(value) && value >= 0 && value !== card.amountOwed) onSave({ amountOwed: value });
            }}
          />
        </label>
        <span className={styles.creditCardAvailable}>Libre {money(card.available)}</span>
      </div>

      {purchases?.map((purchase) => (
        <div key={purchase.id} className={styles.purchaseRow}>
          <div className={styles.purchaseInfo}>
            <span>
              {purchase.name}
              <span className={styles.outlookRowDetail}>
                {purchase.nextNumber === null || purchase.nextAmount === null || !purchase.nextDueDate
                  ? `Liquidada · ${purchase.months} meses`
                  : `${money(purchase.nextAmount)} al mes · faltan ${purchase.remainingMonths} de ${purchase.months} (${money(
                      purchase.remainingAmount,
                    )}) · ${purchase.nextDueDate < today ? 'venció' : 'vence'} ${formatDate(purchase.nextDueDate)}`}
              </span>
            </span>
            <button
              type="button"
              className={uiStyles.iconInlineButton}
              onClick={() => onDeletePurchase(purchase)}
              aria-label={`Eliminar la compra ${purchase.name}`}
            >
              <TrashIcon width={13} height={13} />
            </button>
          </div>
          {purchase.nextNumber !== null && (
            <div className={styles.linkGroup}>
              <button type="button" className={styles.linkButton} onClick={() => onPay(purchase, true)}>
                Pagar mensualidad
              </button>
              <button type="button" className={styles.linkButton} onClick={() => onPay(purchase, false)}>
                Ya la había pagado
              </button>
            </div>
          )}
        </div>
      ))}
      {purchases && (
        <div className={styles.linkGroup}>
          <button type="button" className={styles.linkButton} onClick={onAddPurchase}>
            + Compra a meses
          </button>
        </div>
      )}
    </div>
  );
}
