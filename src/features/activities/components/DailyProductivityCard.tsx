'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { activitiesApi } from '../services/activities.api';
import { DailyProductivity } from '../types/activities.types';
import { LoadError } from './LoadError';

// Productividad = horas de actividades registradas / (24 - horas de sueño
// de ese día). El sueño se muestra como dato estadístico (cuánto dormiste),
// nunca como parte de la productividad -- ver GetDailyProductivityUseCase
// en el backend para el detalle de cómo se evita contar dos veces el
// horario de una rutina de sueño vinculada a una actividad.
// `version` changes when hours of the day are saved, to read the figure again.
export function DailyProductivityCard({ dateIso, version }: { dateIso: string; version: number }) {
  const { accessToken } = useAuth();
  const [data, setData] = useState<DailyProductivity | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // The previous figure stays on screen while the new one arrives.
    let cancelled = false;
    setHasFailed(false);
    activitiesApi
      .getDailyProductivity(dateIso, accessToken)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setHasFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [dateIso, accessToken, attempt, version]);

  if (hasFailed) {
    return <LoadError message="No se pudo cargar la productividad del día." onRetry={() => setAttempt((value) => value + 1)} />;
  }
  if (!data) return null;

  return (
    <div className={uiStyles.card}>
      <p className={uiStyles.cardLabel}>Productividad del día</p>
      {data.percent !== null ? (
        <>
          <p className={uiStyles.bigStat}>{data.percent}%</p>
          <div className={uiStyles.progressTrack} style={{ marginBottom: '0.6rem' }}>
            <div className={uiStyles.progressFill} style={{ transform: `scaleX(${data.percent / 100})` }} />
          </div>
          <p className={uiStyles.cardNote}>
            {data.activityHours}h de actividades sobre {data.targetHours}h disponibles
            {data.sleepHours > 0 ? ` (24h − ${data.sleepHours}h de sueño)` : ''}.
          </p>
        </>
      ) : (
        <p className={uiStyles.cardNote}>No se pudo calcular la productividad de hoy.</p>
      )}
    </div>
  );
}
