'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { CaretDownIcon } from '../../../shared/components/icons/icons';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { OfflineQueuedError } from '../../../shared/lib/api-client';
import { getCurrentWeekYear } from '../../../shared/lib/week';
import { weeklyLogApi } from '../services/weekly-log.api';
import { AnnualCounter, AnnualProductivitySummary, WeekDetail, WeeklyTrend } from '../types/weekly-log.types';
import { formatPercent } from '../utils/format';
import { AddCounterModal } from './AddCounterModal';
import { CategoryDistributionCard } from './CategoryDistributionCard';
import { CountersSection } from './CountersSection';
import { MonthlyTrendCard } from './MonthlyTrendCard';
import { WeekDetailModal } from './WeekDetailModal';
import { WeekHeatmap } from './WeekHeatmap';
import { WeeksList } from './WeeksList';

const CURRENT_YEAR = getCurrentWeekYear();
const YEARS = [CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1];

export function WeeklyLogView() {
  const { accessToken } = useAuth();
  const confirm = useConfirm();
  const [year, setYear] = useState(CURRENT_YEAR);
  const [summary, setSummary] = useState<AnnualProductivitySummary | null>(null);
  const [trend, setTrend] = useState<WeeklyTrend | null>(null);
  const [counters, setCounters] = useState<AnnualCounter[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [failedWeek, setFailedWeek] = useState<number | null>(null);
  // Late responses from an earlier year or week are ignored.
  const loadRequest = useRef(0);
  const weekRequest = useRef(0);
  const [weekDetail, setWeekDetail] = useState<WeekDetail | null>(null);
  const [isCounterModalOpen, setCounterModalOpen] = useState(false);

  const load = useCallback(async () => {
    const request = ++loadRequest.current;
    setIsLoading(true);
    setLoadFailed(false);
    setFailedWeek(null);
    try {
      const [yearSummary, yearCounters, monthlyTrend] = await Promise.all([
        weeklyLogApi.getYear(year, accessToken),
        weeklyLogApi.listCounters(year, accessToken),
        weeklyLogApi.getTrend(accessToken),
      ]);
      if (request !== loadRequest.current) return;
      setSummary(yearSummary);
      setCounters(yearCounters);
      setTrend(monthlyTrend);
    } catch {
      if (request === loadRequest.current) setLoadFailed(true);
    } finally {
      if (request === loadRequest.current) setIsLoading(false);
    }
  }, [year, accessToken]);

  useEffect(() => {
    if (accessToken) load();
  }, [accessToken, load]);

  const handleSelectWeek = async (weekNumber: number) => {
    const request = ++weekRequest.current;
    setFailedWeek(null);
    try {
      const detail = await weeklyLogApi.getWeek(year, weekNumber, accessToken);
      if (request === weekRequest.current) setWeekDetail(detail);
    } catch {
      if (request === weekRequest.current) setFailedWeek(weekNumber);
    }
  };

  // Throws when the note was neither saved nor queued, so the modal keeps it.
  const handleSaveNotes = async (notes: string) => {
    if (!weekDetail) return;
    try {
      await weeklyLogApi.setWeekNotes(weekDetail.year, weekDetail.weekNumber, notes, accessToken);
    } catch (error) {
      if (!(error instanceof OfflineQueuedError)) throw error;
    }
    setWeekDetail(null);
  };

  const handleCreateCounter = async (name: string, value: number) => {
    try {
      await weeklyLogApi.createCounter(name, year, value, accessToken);
    } catch (error) {
      if (!(error instanceof OfflineQueuedError)) throw error;
      setCounterModalOpen(false);
      return;
    }
    setCounterModalOpen(false);
    // Recarga en vez de solo appendear: el POST no trae previousYearValue
    // (ver comentario en weekly-log.api.ts), así que solo el GET tiene el
    // dato correcto si de verdad existe un contador con ese nombre el año
    // anterior.
    try {
      setCounters(await weeklyLogApi.listCounters(year, accessToken));
    } catch {
      setLoadFailed(true);
    }
  };

  const handleDeleteCounter = async (id: string) => {
    const counter = counters.find((c) => c.id === id);
    const ok = await confirm(`Estás a punto de borrar el contador "${counter?.name ?? ''}". ¿Estás seguro?`);
    if (!ok) return;
    try {
      await weeklyLogApi.deleteCounter(id, accessToken);
    } catch (error) {
      if (!(error instanceof OfflineQueuedError)) throw error;
    }
    setCounters((prev) => prev.filter((c) => c.id !== id));
  };

  if (isLoading) {
    return (
      <div className={uiStyles.page}>
        <p className={uiStyles.cardNote}>Cargando…</p>
      </div>
    );
  }

  if (loadFailed || !summary) {
    return (
      <div className={uiStyles.page}>
        <p className={uiStyles.cardNote} role="alert">
          No se pudo cargar el registro semanal.
        </p>
        <button type="button" className={uiStyles.modalPrimaryButton} style={{ alignSelf: 'flex-start' }} onClick={load}>
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className={uiStyles.page} data-tour="weekly-content">
      <div className={uiStyles.pageHeader}>
        <div>
          <h1 className={uiStyles.pageTitle}>Registro semanal</h1>
          <p className={uiStyles.pageSubtitle}>{summary.weeksWithData} de 52 semanas registradas</p>
        </div>
        <div className={uiStyles.selectWrap}>
          <select className={uiStyles.select} value={year} onChange={(event) => setYear(Number(event.target.value))}>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <CaretDownIcon className={uiStyles.selectCaret} />
        </div>
      </div>

      <div className={uiStyles.card}>
        <p className={uiStyles.cardLabel}>Productividad anual {year}</p>
        <p className={uiStyles.bigStat}>
          {formatPercent(summary.annualPercent)}%{' '}
          <span style={{ fontSize: '0.78rem', fontWeight: 400, color: 'var(--color-text-secondary)' }}>
            promedio de {summary.weeksWithData} semanas registradas
          </span>
        </p>
        <div className={uiStyles.progressTrack} style={{ marginBottom: '0.75rem' }}>
          <div
            className={uiStyles.progressFill}
            style={{ transform: `scaleX(${Math.min(Math.max(summary.annualPercent ?? 0, 0), 100) / 100})` }}
          />
        </div>
        <p className={uiStyles.cardNote}>
          Meta ideal = horas del año, menos sueño, menos rutina fija — el resto es tu capacidad productiva real por
          semana.
        </p>
      </div>

      {trend && <MonthlyTrendCard trend={trend} />}

      <div>
        <p className={uiStyles.sectionLabel} style={{ marginBottom: '0.5rem' }}>
          Mapa de semanas
        </p>
        <WeekHeatmap weeks={summary.weeks} onSelectWeek={handleSelectWeek} />
        {failedWeek !== null && (
          <p className={uiStyles.cardNote} role="alert" style={{ marginTop: '0.5rem' }}>
            No se pudo cargar la semana {failedWeek}.{' '}
            <button type="button" className={uiStyles.modalCancelButton} onClick={() => handleSelectWeek(failedWeek)}>
              Reintentar
            </button>
          </p>
        )}
      </div>

      <WeeksList weeks={summary.weeks} onSelectWeek={handleSelectWeek} />

      <CategoryDistributionCard categories={summary.categoryDistribution} />

      <CountersSection
        counters={counters}
        year={year}
        onAddClick={() => setCounterModalOpen(true)}
        onDelete={handleDeleteCounter}
      />

      {weekDetail && (
        <WeekDetailModal
          key={`${weekDetail.year}-${weekDetail.weekNumber}`}
          detail={weekDetail}
          onClose={() => setWeekDetail(null)}
          onSaveNotes={handleSaveNotes}
        />
      )}
      {isCounterModalOpen && <AddCounterModal onClose={() => setCounterModalOpen(false)} onCreate={handleCreateCounter} />}
    </div>
  );
}
