'use client';

import { FormEvent, useState } from 'react';
import { TrashIcon } from '../../../shared/components/icons/icons';
import { useConfirm } from '../../../shared/components/ui/ConfirmProvider';
import { Modal, ModalCancelButton } from '../../../shared/components/ui/Modal';
import uiStyles from '../../../shared/components/ui/ui.module.css';
import { useSave } from '../../finance/components/useSave';
import { expensesApi } from '../services/expenses.api';
import { ExpenseCategory } from '../types/expenses.types';
import { categoryNameError } from '../utils/charts';
import styles from './expenses.module.css';

interface CategoriesModalProps {
  categories: ExpenseCategory[];
  accessToken?: string | null;
  onChange: (categories: ExpenseCategory[]) => void;
  onClose: () => void;
}

const byName = (a: ExpenseCategory, b: ExpenseCategory) => a.name.localeCompare(b.name, 'es');

export function CategoriesModal({ categories, accessToken, onChange, onClose }: CategoriesModalProps) {
  const confirm = useConfirm();
  const { notice, save } = useSave();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);

  // true = guardado (o en cola sin conexión); false = rechazado, con su mensaje.
  const attempt = async (action: () => Promise<unknown>) => {
    setError(null);
    setSaving(true);
    try {
      await save(action);
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo guardar la categoría.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    const invalid = categoryNameError(draft, categories);
    if (invalid) {
      setError(invalid);
      return;
    }
    // Sin red no hay id todavía: aparece en la lista al sincronizar.
    const saved = await attempt(async () => {
      const created = await expensesApi.createCategory(draft.trim(), accessToken);
      onChange([...categories, created].sort(byName));
    });
    if (saved) setDraft('');
  };

  const handleRename = async (category: ExpenseCategory, input: HTMLInputElement) => {
    const name = input.value.trim();
    if (name === category.name) return;
    const invalid = categoryNameError(name, categories, category.id);
    if (invalid) {
      setError(invalid);
      input.value = category.name;
      return;
    }
    const saved = await attempt(() => expensesApi.renameCategory(category.id, name, accessToken));
    if (saved) onChange(categories.map((item) => (item.id === category.id ? { ...item, name } : item)).sort(byName));
    else input.value = category.name;
  };

  const handleDelete = async (category: ExpenseCategory) => {
    const ok = await confirm(
      `Estás a punto de borrar la categoría "${category.name}". Sus gastos quedarán "Sin categoría". ¿Estás seguro?`,
    );
    if (!ok) return;
    const saved = await attempt(() => expensesApi.deleteCategory(category.id, accessToken));
    if (saved) onChange(categories.filter((item) => item.id !== category.id));
  };

  return (
    <Modal title="Categorías de gasto" onClose={onClose} hasUnsavedChanges={draft.trim() !== ''}>
      <form onSubmit={handleCreate} className={uiStyles.modalForm}>
        <div className={styles.newCategoryRow}>
          <input
            className={uiStyles.modalInput}
            value={draft}
            maxLength={60}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Nueva categoría"
            aria-label="Nombre de la nueva categoría"
          />
          <button type="submit" className={uiStyles.modalPrimaryButton} disabled={isSaving}>
            Crear
          </button>
        </div>

        {error && (
          <p className={styles.errorNote} role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className={uiStyles.cardNote} role="status">
            {notice}
          </p>
        )}

        <div>
          {categories.length === 0 ? (
            <p className={uiStyles.cardNote}>Todavía no tienes categorías.</p>
          ) : (
            categories.map((category) => (
              <div key={`${category.id}:${category.name}`} className={uiStyles.editableRow}>
                <input
                  className={uiStyles.editableRowName}
                  defaultValue={category.name}
                  maxLength={60}
                  aria-label={`Renombrar ${category.name}`}
                  onBlur={(event) => handleRename(category, event.target)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    // Enter guarda el nombre, no envía el formulario de "Crear".
                    event.preventDefault();
                    event.currentTarget.blur();
                  }}
                />
                <button
                  type="button"
                  className={uiStyles.iconInlineButton}
                  onClick={() => handleDelete(category)}
                  aria-label={`Eliminar ${category.name}`}
                >
                  <TrashIcon width={13} height={13} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className={uiStyles.modalActions}>
          <ModalCancelButton className={uiStyles.modalCancelButton}>Cerrar</ModalCancelButton>
        </div>
      </form>
    </Modal>
  );
}
