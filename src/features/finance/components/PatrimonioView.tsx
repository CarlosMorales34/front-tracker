'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { Spinner } from '../../../shared/components/ui/Spinner';
import { getCurrentWeekStartIso } from '../../../shared/lib/week';
import { creditCardsApi } from '../services/credit-cards.api';
import { financeApi } from '../services/finance.api';
import {
  CardInstallment,
  CardInstallmentList,
  CreateCardInstallmentInput,
  CreateCreditCardInput,
  CreditCard,
  FinanceWeekSummary,
  UpdateCreditCardInput,
} from '../types/finance.types';
import { formatMoney } from '../utils/outlook';
import { CapitalSection } from './CapitalSection';
import { DebtsSection } from './DebtsSection';
import { FinanceTabs } from './FinanceTabs';
import { NetWorthCard } from './NetWorthCard';
import { ReconcileWalletModal } from './ReconcileWalletModal';
import { LoadError } from './LoadError';
import { useSave } from './useSave';
import styles from './finance.module.css';

export function PatrimonioView() {
  const { accessToken } = useAuth();
  const confirm = useConfirm();
  const [summary, setSummary] = useState<FinanceWeekSummary | null>(null);
  const [creditCards, setCreditCards] = useState<CreditCard[]>([]);
  const [installments, setInstallments] = useState<CardInstallmentList | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);
  const [isReconcileOpen, setReconcileOpen] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const { notice, save } = useSave();

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const [current, cards, purchases] = await Promise.all([
        financeApi.getWeekSummary(getCurrentWeekStartIso(), accessToken),
        creditCardsApi.list(accessToken),
        // The rest of the page does not depend on it.
        creditCardsApi.listInstallments(accessToken).catch(() => null),
      ]);
      setSummary(current);
      setCreditCards(cards);
      setInstallments(purchases);
    } catch {
      setLoadError(true);
    }
  }, [accessToken]);

  useEffect(() => {
    if (accessToken) load();
  }, [accessToken, load]);

  const handleReconcile = async (countedBalance: number, reason: string | null) => {
    const queued = await save(() => financeApi.reconcileWallet(countedBalance, reason, accessToken));
    setReconcileOpen(false);
    if (!queued) load();
  };

  // A rejected change is shown and the figures reloaded.
  const applyCardChange = async (action: () => Promise<unknown>) => {
    setCardError(null);
    try {
      if (!(await save(action))) load();
    } catch (err) {
      setCardError(err instanceof Error ? err.message : 'No se pudo guardar el cambio.');
      load();
    }
  };

  // Errors stay in the form that is open.
  const handleCreateCreditCard = async (input: CreateCreditCardInput) => {
    if (!(await save(() => creditCardsApi.create(input, accessToken)))) load();
  };

  const handleCreatePurchase = async (cardId: string, input: CreateCardInstallmentInput) => {
    if (!(await save(() => creditCardsApi.createInstallment(cardId, input, accessToken)))) load();
  };

  const handleSaveCreditCard = (id: string, changes: UpdateCreditCardInput) =>
    applyCardChange(() => creditCardsApi.update(id, changes, accessToken));

  const handlePayPurchase = async (card: CreditCard, purchase: CardInstallment, adjustBalances: boolean) => {
    const { nextNumber, nextAmount } = purchase;
    if (nextNumber === null || nextAmount === null) return;
    const which = `la mensualidad ${nextNumber} de ${purchase.months} de "${purchase.name}"`;
    const ok = await confirm({
      message: adjustBalances
        ? `Se pagará ${which}: ${formatMoney(nextAmount, currencySymbol)} salen de tu cartera y de "Por pagar" de ${card.name}.`
        : `Se marcará como pagada ${which}, sin mover tu cartera ni "Por pagar".`,
      confirmLabel: adjustBalances ? 'Sí, pagar' : 'Sí, marcar pagada',
    });
    if (ok) await applyCardChange(() => creditCardsApi.payInstallment(purchase.id, nextNumber, adjustBalances, accessToken));
  };

  const handleDeletePurchase = async (purchase: CardInstallment) => {
    const ok = await confirm(
      `Se borrará la compra "${purchase.name}". Si al registrarla se sumó a "Por pagar", se le resta lo que falta por pagar.`,
    );
    if (ok) await applyCardChange(() => creditCardsApi.deleteInstallment(purchase.id, accessToken));
  };

  const handleDeleteCreditCard = async (id: string) => {
    const card = creditCards.find((c) => c.id === id);
    const ok = await confirm(`Estás a punto de borrar la tarjeta "${card?.name ?? ''}" y sus compras a meses. ¿Estás seguro?`);
    if (!ok) return;
    if (await save(() => creditCardsApi.delete(id, accessToken))) {
      setCreditCards((prev) => prev.filter((c) => c.id !== id));
    } else load();
  };

  if (loadError) {
    return (
      <div className={uiStyles.page}>
        <FinanceTabs />
        <LoadError onRetry={load} />
      </div>
    );
  }

  if (!summary) {
    return (
      <div className={uiStyles.page}>
        <FinanceTabs />
        <Spinner />
      </div>
    );
  }

  const currencySymbol = summary.currency === 'mixed' ? '$' : summary.currency === 'USD' ? 'US$' : '$';

  return (
    <div className={uiStyles.page}>
      <div className={uiStyles.pageHeader}>
        <div>
          <h1 className={uiStyles.pageTitle}>Finanzas</h1>
          <p className={uiStyles.pageSubtitle}>Flujo, presupuesto y posición</p>
        </div>
      </div>

      <FinanceTabs />

      {notice && <p className={uiStyles.cardNote} role="status">{notice}</p>}

      <NetWorthCard netWorth={summary.netWorth} currencySymbol={currencySymbol} />

      <div>
        <div className={uiStyles.sectionHeader}>
          <span className={uiStyles.sectionLabel}>Liquidez</span>
          <button type="button" className={styles.linkButton} onClick={() => setReconcileOpen(true)}>
            Conciliar saldo
          </button>
        </div>
        <div className={uiStyles.card}>
          <div className={styles.assetRow}>
            <div>
              <p className={styles.assetName}>Cartera</p>
              <p className={uiStyles.cardNote}>Saldo calculado hoy</p>
            </div>
            <span className={styles.assetAmount}>
              {currencySymbol}
              {summary.walletBalance.toLocaleString('es-MX')}
            </span>
          </div>
        </div>
      </div>

      <CapitalSection
        creditCards={creditCards}
        installments={installments}
        currencySymbol={currencySymbol}
        onCreateCard={handleCreateCreditCard}
        onSaveCard={handleSaveCreditCard}
        onDeleteCard={handleDeleteCreditCard}
        onCreatePurchase={handleCreatePurchase}
        onPayPurchase={handlePayPurchase}
        onDeletePurchase={handleDeletePurchase}
      />
      {cardError && (
        <p className={uiStyles.cardNote} style={{ color: 'var(--color-danger)' }} role="alert">
          {cardError}
        </p>
      )}

      <DebtsSection currencySymbol={currencySymbol} accessToken={accessToken} />

      {isReconcileOpen && (
        <ReconcileWalletModal
          currentBalance={summary.walletBalance}
          currencySymbol={currencySymbol}
          onClose={() => setReconcileOpen(false)}
          onReconcile={handleReconcile}
        />
      )}
    </div>
  );
}
