'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '../../../features/auth/context/AuthContext';
import { PaymentPlanView } from '../../../features/finance/components/PaymentPlanView';
import { DashboardShell } from '../../../shared/components/layout/DashboardShell';
import { Spinner } from '../../../shared/components/ui/Spinner';

export default function FinanzasPagosPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.replace('/login');
    }
  }, [isAuthLoading, user, router]);

  if (isAuthLoading || !user) {
    return (
      <DashboardShell>
        <Spinner />
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <PaymentPlanView />
    </DashboardShell>
  );
}
