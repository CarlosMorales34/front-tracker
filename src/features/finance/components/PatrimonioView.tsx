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
import { AddDebtPaymentModal } from './AddDebtPaymentModal';
import { CapitalSection } from './CapitalSection';
import { DebtSimulatorModal } from './DebtSimulatorModal';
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
  const [isSimulatorOpen, setSimulatorOpen] = useState(false);
  const [isReconcileOpen, setReconcileOpen] = useState(false);
  const [isDebtPaymentOpen, setDebtPaymentOpen] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [debtError, setDebtError] = useState<string | null>(null);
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

  const handleAddDebtPayment = async (amount: number, interestAmount: number) => {
    const queued = await save(() =>
      financeApi.addDebtPayment({ weekStartDate: getCurrentWeekStartIso(), amount, interestAmount }, accessToken),
    );
    setDebtPaymentOpen(false);
    if (!queued) load();
  };

  const handleSaveDebtTotal = async (debtTotal: number) => {
    setDebtError(null);
    try {
      if (!(await save(() => financeApi.updateSettings({ debtTotal }, accessToken)))) load();
    } catch (err) {
      setDebtError(err instanceof Error ? err.message : 'No se pudo guardar la deuda.');
    }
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

      <div>
        <div className={uiStyles.sectionHeader}>
          <span className={uiStyles.sectionLabel}>Deudas</span>
          <span className={styles.linkGroup}>
            <button type="button" className={styles.linkButton} onClick={() => setSimulatorOpen(true)}>
              Simular pagos
            </button>
            <button type="button" className={styles.linkButton} onClick={() => setDebtPaymentOpen(true)}>
              Registrar abono
            </button>
          </span>
        </div>
        <div className={uiStyles.card}>
          <div className={styles.assetRow}>
            <div>
              <p className={styles.assetName}>Deuda restante</p>
              {summary.weekAbono > 0 && (
                <p className={uiStyles.cardNote}>
                  Abono de esta semana: {currencySymbol}
                  {summary.weekAbono.toLocaleString('es-MX')}
                </p>
              )}
            </div>
            <span className={styles.assetAmount}>
              {/* Sin deuda capturada (o ya cubierta) no se pinta como $0. */}
              {summary.debtRemaining > 0 ? `${currencySymbol}${summary.debtRemaining.toLocaleString('es-MX')}` : 'Sin deuda capturada'}
            </span>
          </div>
          {summary.debtRemaining <= 0 && summary.debtPaid > 0 && (
            <p className={uiStyles.cardNote}>
              Hay abonos registrados y ningún saldo pendiente: ya cubriste la deuda capturada o todavía no capturas cuánto debes.
            </p>
          )}
          <div className={styles.debtRow}>
            <label className={styles.debtRowLabel} htmlFor="debt-total">
              Deuda total actual
            </label>
            <input
              key={summary.debtRemaining}
              id="debt-total"
              className={styles.debtInput}
              type="number"
              step="0.01"
              min="0"
              defaultValue={summary.debtRemaining > 0 ? summary.debtRemaining : ''}
              placeholder="Capturar"
              onBlur={(event) => {
                const value = Number(event.target.value);
                if (event.target.value !== '' && Number.isFinite(value) && value >= 0 && value !== summary.debtRemaining) {
                  handleSaveDebtTotal(value);
                }
              }}
            />
          </div>
          {debtError && (
            <p className={uiStyles.cardNote} style={{ color: 'var(--color-danger)' }}>
              {debtError}
            </p>
          )}
        </div>
        <p className={uiStyles.cardNote}>
          Captura lo que debes hoy. Cada abono baja la liquidez y, con su parte de capital, la deuda, que nunca queda por debajo de cero.
        </p>
      </div>

      {isReconcileOpen && (
        <ReconcileWalletModal
          currentBalance={summary.walletBalance}
          currencySymbol={currencySymbol}
          onClose={() => setReconcileOpen(false)}
          onReconcile={handleReconcile}
        />
      )}
      {isSimulatorOpen && (
        <DebtSimulatorModal
          currencySymbol={currencySymbol}
          initialBalance={summary.debtRemaining}
          onClose={() => setSimulatorOpen(false)}
        />
      )}
      {isDebtPaymentOpen && (
        <AddDebtPaymentModal
          currencySymbol={currencySymbol}
          onClose={() => setDebtPaymentOpen(false)}
          onCreate={handleAddDebtPayment}
        />
      )}
    </div>
  );
}
