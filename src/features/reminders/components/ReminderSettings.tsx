'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import dashboardStyles from '../../dashboard/components/dashboard.module.css';
import { areNotificationsEnabled, notificationsSupported, setNotificationsEnabled } from '../services/notifications';
import { notifyDueReminders } from './ReminderNotifier';

const BLOCKED = 'El navegador tiene bloqueadas las notificaciones. Actívalas en los permisos de este sitio.';

export function ReminderSettings() {
  const { user, accessToken, modules } = useAuth();
  // Read after mount: the server render knows nothing about this device.
  const [supported, setSupported] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const isSupported = notificationsSupported();
    setSupported(isSupported);
    setEnabled(Boolean(user && isSupported && Notification.permission === 'granted' && areNotificationsEnabled(user.id)));
    if (isSupported && Notification.permission === 'denied') setMessage(BLOCKED);
  }, [user]);

  if (!user) return null;

  const toggle = async () => {
    setMessage(null);
    if (enabled) {
      setNotificationsEnabled(user.id, false);
      setEnabled(false);
      return;
    }
    // Permission is only asked here, when the user turns them on.
    const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (permission !== 'granted') {
      if (permission === 'denied') setMessage(BLOCKED);
      return;
    }
    setNotificationsEnabled(user.id, true);
    setEnabled(true);
    if (accessToken && modules) void notifyDueReminders(accessToken, user.id, modules);
  };

  return (
    <section className={dashboardStyles.card}>
      <p className={dashboardStyles.cardLabel}>Recordatorios</p>
      <p className={dashboardStyles.cardNote} style={{ marginBottom: '0.7rem' }}>
        En Inicio verás los cortes y pagos de tarjeta, los gastos fijos por cobrarse y si ayer quedó sin horario.
      </p>
      {supported ? (
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={enabled} onChange={toggle} />
          Avisarme también con notificaciones mientras la app esté abierta
        </label>
      ) : (
        <p className={dashboardStyles.cardNote}>Este navegador no permite notificaciones.</p>
      )}
      {message && (
        <p className={dashboardStyles.cardNote} role="alert" style={{ color: 'var(--color-danger)', marginTop: '0.6rem' }}>
          {message}
        </p>
      )}
    </section>
  );
}
