'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../features/auth/context/AuthContext';
import { DashboardHome } from '../../features/dashboard/components/DashboardHome';
import { homeApi } from '../../features/dashboard/services/home.api';
import { DashboardData } from '../../features/dashboard/types/dashboard.types';
import { RemindersCard } from '../../features/reminders/components/RemindersCard';
import { DashboardShell } from '../../shared/components/layout/DashboardShell';
import { subscribeQueueDrained } from '../../shared/lib/offline/mutation-queue';
import { Spinner } from '../../shared/components/ui/Spinner';
import uiStyles from '../../shared/components/ui/ui.module.css';

// Home post-login. Igual que /metrics, redirige a /login si el refresh
// silencioso de sesión (ver AuthContext) no encuentra usuario.
export default function DashboardPage() {
  const router = useRouter();
  const { user, accessToken, isLoading: isAuthLoading } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.replace('/login');
    }
  }, [isAuthLoading, user, router]);

  const loadSummary = useCallback(async () => {
    setIsLoadingSummary(true);
    setLoadFailed(false);
    try {
      setData(await homeApi.getSummary(accessToken));
    } catch {
      setLoadFailed(true);
    } finally {
      setIsLoadingSummary(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (user) loadSummary();
  }, [user, loadSummary]);

  // Offline changes move the streak and balances once they reach the server.
  useEffect(
    () =>
      subscribeQueueDrained(() => {
        homeApi.getSummary(accessToken).then(setData, () => {});
      }),
    [accessToken],
  );

  if (isAuthLoading || !user || isLoadingSummary) {
    return (
      <DashboardShell>
        <Spinner />
      </DashboardShell>
    );
  }

  if (loadFailed || !data) {
    return (
      <DashboardShell>
        <p role="alert">No se pudo cargar tu inicio.</p>
        <button type="button" className={uiStyles.modalPrimaryButton} onClick={loadSummary}>
          Reintentar
        </button>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <RemindersCard />
      <DashboardHome name={user.name} data={data} />
    </DashboardShell>
  );
}
