'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { financeApi } from '../../finance/services/finance.api';
import { PaymentPlan } from '../../finance/types/payment-plan.types';
import { formatMoney } from '../../finance/utils/outlook';
import { nextPayments } from '../../finance/utils/payment-plan';

// Hidden until there is something to pay, or when it cannot be loaded.
export function NextPaymentsCard() {
  const { accessToken, modules } = useAuth();
  const hidden = modules?.hasFinance === false;
  const [plan, setPlan] = useState<PaymentPlan | null>(null);

  useEffect(() => {
    if (!accessToken || hidden) return;
    financeApi.getPaymentPlan(accessToken).then(setPlan).catch(() => setPlan(null));
  }, [accessToken, hidden]);

  const next = plan && nextPayments(plan);
  if (hidden || !next || (next.count === 0 && next.overdue === 0)) return null;

  return (
    <Link href="/finanzas/pagos" className={uiStyles.card} style={{ display: 'block', color: 'inherit', textDecoration: 'none' }}>
      <p className={uiStyles.cardLabel}>{next.title}</p>
      <p className={uiStyles.midStat}>{formatMoney(next.total, plan.currency === 'USD' ? 'US$' : '$')}</p>
      <p className={uiStyles.cardNote}>
        {next.count === 1 ? '1 pago' : `${next.count} pagos`}
        {next.overdue > 0 && ` · ${next.overdue === 1 ? '1 vencido' : `${next.overdue} vencidos`}`}
      </p>
    </Link>
  );
}
