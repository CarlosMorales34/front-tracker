'use client';

import { useState } from 'react';
import { PlusIcon } from '../../../shared/components/icons/icons';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import {
  CardInstallment,
  CardInstallmentList,
  CreateCardInstallmentInput,
  CreateCreditCardInput,
  CreditCard,
  UpdateCreditCardInput,
} from '../types/finance.types';
import { sumMoney } from '../utils/cards';
import { formatMoney } from '../utils/outlook';
import { AddCreditCardModal } from './AddCreditCardModal';
import { AddInstallmentModal } from './AddInstallmentModal';
import { CreditCardRow } from './CreditCardRow';

interface CapitalSectionProps {
  creditCards: CreditCard[];
  // null = could not be loaded.
  installments: CardInstallmentList | null;
  currencySymbol: string;
  onCreateCard: (input: CreateCreditCardInput) => Promise<void>;
  onSaveCard: (id: string, changes: UpdateCreditCardInput) => Promise<void>;
  onDeleteCard: (id: string) => Promise<void>;
  onCreatePurchase: (cardId: string, input: CreateCardInstallmentInput) => Promise<void>;
  onPayPurchase: (card: CreditCard, purchase: CardInstallment, adjustBalances: boolean) => Promise<void>;
  onDeletePurchase: (purchase: CardInstallment) => Promise<void>;
}

// Solo tarjetas de crédito -- la liquidez (Cartera/Conciliar saldo) y la
// deuda viven directo en PatrimonioView, como sus propias secciones (ver
// mockup de referencia: Liquidez / Tarjetas / Deudas son 3 bloques
// separados, ya no una sola tarjeta "Capital" colapsable con un total que
// sumaba crédito como si fuera propio).
export function CapitalSection({
  creditCards,
  installments,
  currencySymbol,
  onCreateCard,
  onSaveCard,
  onDeleteCard,
  onCreatePurchase,
  onPayPurchase,
  onDeletePurchase,
}: CapitalSectionProps) {
  const [isCardModalOpen, setCardModalOpen] = useState(false);
  const [purchaseCard, setPurchaseCard] = useState<CreditCard | null>(null);
  const totalAvailableCredit = sumMoney(creditCards.map((card) => card.available));

  return (
    <div>
      <div className={uiStyles.sectionHeader} data-tour="finanzas-capital">
        <span className={uiStyles.sectionLabel}>
          Tarjetas de crédito · libre {formatMoney(totalAvailableCredit, currencySymbol)}
        </span>
        <button
          type="button"
          className={uiStyles.iconOnlyButton}
          onClick={() => setCardModalOpen(true)}
          aria-label="Nueva tarjeta de crédito"
        >
          <PlusIcon />
        </button>
      </div>

      {creditCards.length === 0 ? (
        <p className={uiStyles.cardNote}>Todavía no tienes tarjetas registradas.</p>
      ) : (
        creditCards.map((card) => (
          <CreditCardRow
            key={card.id}
            card={card}
            currencySymbol={currencySymbol}
            purchases={installments?.available ? installments.purchases.filter((p) => p.cardId === card.id) : null}
            onSave={(changes) => onSaveCard(card.id, changes)}
            onDelete={() => onDeleteCard(card.id)}
            onAddPurchase={() => setPurchaseCard(card)}
            onPay={(purchase, adjustBalances) => onPayPurchase(card, purchase, adjustBalances)}
            onDeletePurchase={onDeletePurchase}
          />
        ))
      )}
      <p className={uiStyles.cardNote}>El crédito disponible se muestra por separado y no se suma al patrimonio.</p>
      {installments && !installments.available && (
        <p className={uiStyles.cardNote}>Las compras a meses aún no están activadas: falta actualizar la base de datos.</p>
      )}

      {isCardModalOpen && (
        <AddCreditCardModal
          currencySymbol={currencySymbol}
          onClose={() => setCardModalOpen(false)}
          onCreate={async (input) => {
            await onCreateCard(input);
            setCardModalOpen(false);
          }}
        />
      )}
      {purchaseCard && (
        <AddInstallmentModal
          cardName={purchaseCard.name}
          currencySymbol={currencySymbol}
          onClose={() => setPurchaseCard(null)}
          onCreate={async (input) => {
            await onCreatePurchase(purchaseCard.id, input);
            setPurchaseCard(null);
          }}
        />
      )}
    </div>
  );
}
