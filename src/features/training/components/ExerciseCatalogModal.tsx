'use client';

import { useState } from 'react';
import { useAuth } from '../../auth/context/AuthContext';
import { Modal, ModalCancelButton } from '../../../shared/components/ui/Modal';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { CatalogExercise, MUSCLE_GROUPS, MuscleGroup } from '../types/workout.types';
import { exerciseCatalogApi } from '../services/exercise-catalog.api';
import { trainingErrorMessage } from '../services/training-fetch';
import { exerciseAliasFamily } from '../utils/exercise-alias-candidates';
import styles from './training.module.css';

interface Props {
  catalog: CatalogExercise[];
  status: 'loading' | 'ready' | 'unavailable';
  offline: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function ExerciseCatalogModal({ catalog, status, offline, onClose, onChanged }: Props) {
  const { accessToken } = useAuth();
  const confirm = useConfirm();
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [targetId, setTargetId] = useState('');
  const [group, setGroup] = useState<MuscleGroup | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 'group' leaves a name being edited as unsaved.
  const [saved, setSaved] = useState<false | 'change' | 'group'>(false);
  const selected = catalog.find(ex => ex.id === id);
  const target = catalog.find(ex => ex.id === targetId);
  const family = selected ? exerciseAliasFamily(selected.name) : null;
  const candidates = family ? catalog.filter(ex => ex.id !== id && exerciseAliasFamily(ex.name) === family) : [];
  const hasUnsavedName = saved !== 'change' && selected !== undefined && name.trim() !== selected.name;
  const run = async (operation: () => Promise<void>, kind: 'change' | 'group' = 'change') => {
    setSaving(true); setError(null); setSaved(false);
    try { await operation(); setSaved(kind); onChanged(); }
    catch (error) { setError(trainingErrorMessage(error, 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.')); }
    finally { setSaving(false); }
  };
  const merge = async () => {
    if (offline || !selected || !target || selected.id === target.id) return;
    if (!await confirm({ title: 'Unificar ejercicios', confirmLabel: 'Unificar', message: `Unificar "${selected.name}" con "${target.name}". Se conservan todos los registros y sus cargas, series y repeticiones. ¿Son el mismo ejercicio y variante?` })) return;
    await run(async () => { await exerciseCatalogApi.merge(id, targetId, accessToken); setId(targetId); setName(target.name); setGroup(target.muscleGroup ?? null); setTargetId(''); });
  };
  const changeGroup = (next: MuscleGroup | null) => {
    const previous = group;
    setGroup(next);
    return run(async () => {
      try { await exerciseCatalogApi.setMuscleGroup(id, next, accessToken); }
      catch (error) { setGroup(previous); throw error; }
    }, 'group');
  };
  return <Modal title="Catálogo de ejercicios" onClose={onClose} hasUnsavedChanges={hasUnsavedName}>
    <div className={uiStyles.modalForm}>
      {offline && <p role="status">Puedes consultar el catálogo sin conexión. Para renombrar, clasificar o unificar ejercicios, vuelve a conectarte.</p>}
      {status === 'loading' && <p role="status">Cargando catálogo…</p>}
      {status === 'unavailable' && <p role="alert">No se pudo actualizar el catálogo. <button type="button" onClick={onChanged}>Reintentar</button></p>}
      {status === 'ready' && catalog.length === 0 && <p className={uiStyles.cardNote}>Todavía no tienes ejercicios en el catálogo.</p>}
      {catalog.length > 0 && <label className={uiStyles.modalLabel}>Ejercicio<select aria-label="Ejercicio" className={uiStyles.modalInput} value={id} disabled={saving} onChange={event => {
        setSaved(false); setError(null);
        const exercise = catalog.find(ex => ex.id === event.target.value); setId(event.target.value); setName(exercise?.name ?? ''); setGroup(exercise?.muscleGroup ?? null); setTargetId('');
      }}><option value="">Seleccionar ejercicio</option>{catalog.map(ex => <option key={ex.id} value={ex.id}>{ex.name} · {ex.recordCount} registros</option>)}</select></label>}
      {selected && <>
        <label className={uiStyles.modalLabel}>Nombre único<input className={uiStyles.modalInput} maxLength={255} value={name} onChange={e => { setSaved(false); setName(e.target.value); }} /></label>
        <button type="button" className={uiStyles.modalPrimaryButton} disabled={offline || saving || !name.trim() || name.trim() === selected.name} onClick={() => run(() => exerciseCatalogApi.rename(id, name.trim(), accessToken))}>Guardar nombre</button>
        {selected.muscleGroup !== undefined && <label className={uiStyles.modalLabel}>Grupo muscular<select aria-label="Grupo muscular" className={uiStyles.modalInput} value={group ?? ''} disabled={offline || saving} onChange={e => changeGroup((e.target.value || null) as MuscleGroup | null)}><option value="">Sin clasificar</option>{MUSCLE_GROUPS.map(option => <option key={option} value={option}>{option}</option>)}</select></label>}
        <p className={uiStyles.cardNote}>Otros nombres reconocidos: {selected.aliases.join(', ') || selected.name}.</p>
        {candidates.length > 0 && <label className={uiStyles.modalLabel}>Nombres posiblemente equivalentes<select className={uiStyles.modalInput} value={targetId} onChange={e => setTargetId(e.target.value)}><option value="">Revisar equivalencia</option>{candidates.map(ex => <option key={ex.id} value={ex.id}>{ex.name}</option>)}</select></label>}
        <label className={uiStyles.modalLabel}>Es el mismo ejercicio que<select className={uiStyles.modalInput} value={targetId} onChange={e => setTargetId(e.target.value)}><option value="">Elegir nombre a conservar</option>{catalog.filter(ex => ex.id !== id).map(ex => <option key={ex.id} value={ex.id}>{ex.name}</option>)}</select></label>
        {target && <p className={uiStyles.cardNote}>Quedarán {selected.recordCount + target.recordCount} registros bajo «{target.name}». Los nombres anteriores seguirán reconocidos.</p>}
        <button type="button" className={uiStyles.modalPrimaryButton} disabled={offline || saving || !target || target.id === id} onClick={merge}>Unificar historial</button>
      </>}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Cambio guardado.</p>}
      <div className={`${uiStyles.modalActions} ${styles.trainingModalActions}`}><ModalCancelButton className={uiStyles.modalCancelButton}>Cerrar</ModalCancelButton></div>
    </div>
  </Modal>;
}
