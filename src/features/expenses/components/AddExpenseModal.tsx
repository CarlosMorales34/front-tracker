'use client';

import { FormEvent, useRef, useState } from 'react';
import { Modal, ModalCancelButton } from '../../../shared/components/ui/Modal';
import styles from '../../../shared/components/ui/ui.module.css';
import { ExpenseCategory, ExpenseConcept } from '../types/expenses.types';
import { UNCATEGORIZED_NAME } from '../utils/charts';

// Shortcuts shown; the other concepts only suggest a category while typing.
const SHORTCUTS = 6;

interface AddExpenseModalProps {
  title: string;
  currencySymbol: string;
  categories: ExpenseCategory[];
  concepts?: ExpenseConcept[];
  onClose: () => void;
  onCreate: (name: string, amount: number, categoryId: string | null, keepOpen: boolean) => Promise<void> | void;
}

export function AddExpenseModal({ title, currencySymbol, categories, concepts = [], onClose, onCreate }: AddExpenseModalProps) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  // null = the user has not chosen one, so the concept suggests it.
  const [chosenCategory, setChosenCategory] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [hasError, setError] = useState(false);
  const saving = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);

  const typed = name.trim().toLowerCase();
  const suggested = concepts.find((concept) => concept.name.toLowerCase() === typed)?.categoryId;
  const categoryId = chosenCategory ?? (categories.some((category) => category.id === suggested) ? suggested! : '');

  const pick = (concept: ExpenseConcept) => {
    setName(concept.name);
    setAmount(String(concept.amount));
    setChosenCategory(null);
  };

  const create = async (keepOpen: boolean) => {
    const parsedAmount = Number(amount);
    if (saving.current || !name.trim() || !Number.isFinite(parsedAmount)) return;
    saving.current = true;
    setSaving(true);
    setError(false);
    try {
      await onCreate(name.trim(), parsedAmount, categoryId || null, keepOpen);
      if (keepOpen) {
        setName('');
        setAmount('');
        setChosenCategory(null);
        nameInput.current?.focus();
      }
    } catch {
      setError(true);
    } finally {
      saving.current = false;
      setSaving(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void create(false);
  };

  return (
    // Shortcuts fill the fields without a change event, so dirtiness is given.
    <Modal title={title} onClose={onClose} hasUnsavedChanges={Boolean(name || amount)}>
      <form onSubmit={handleSubmit} className={styles.modalForm} data-tour="expense-modal-form">
        {concepts.length > 0 && (
          <div className={styles.conceptChips} role="group" aria-label="Conceptos recientes">
            {concepts.slice(0, SHORTCUTS).map((concept) => (
              <button key={concept.name} type="button" className={styles.conceptChip} onClick={() => pick(concept)}>
                {concept.name} · {currencySymbol}{concept.amount}
              </button>
            ))}
          </div>
        )}
        <label className={styles.modalLabel}>
          Concepto
          <input
            ref={nameInput}
            className={styles.modalInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. Café"
            autoFocus
            data-tour="expense-name-input"
          />
        </label>
        <label className={styles.modalLabel}>
          Monto ({currencySymbol})
          <input
            className={styles.modalInput}
            type="number"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="0"
            data-tour="expense-amount-input"
          />
        </label>
        {categories.length > 0 && (
          <label className={styles.modalLabel}>
            Categoría
            <select className={styles.modalInput} value={categoryId} onChange={(event) => setChosenCategory(event.target.value)}>
              <option value="">{UNCATEGORIZED_NAME}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {hasError && <p role="alert">No se pudo guardar el gasto. Revisa el monto e inténtalo de nuevo.</p>}
        <button type="button" className={styles.modalWideButton} disabled={isSaving} onClick={() => void create(true)}>
          Guardar y agregar otro
        </button>
        <div className={styles.modalActions}>
          <ModalCancelButton className={styles.modalCancelButton}>
            Cancelar
          </ModalCancelButton>
          <button type="submit" className={styles.modalPrimaryButton} disabled={isSaving}>
            Agregar
          </button>
        </div>
      </form>
    </Modal>
  );
}
