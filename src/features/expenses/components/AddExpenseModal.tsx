'use client';

import { FormEvent, useState } from 'react';
import { Modal, ModalCancelButton } from '../../../shared/components/ui/Modal';
import styles from '../../../shared/components/ui/ui.module.css';
import { ExpenseCategory } from '../types/expenses.types';
import { UNCATEGORIZED_NAME } from '../utils/charts';

interface AddExpenseModalProps {
  title: string;
  currencySymbol: string;
  categories: ExpenseCategory[];
  onClose: () => void;
  onCreate: (name: string, amount: number, categoryId: string | null) => void;
}

export function AddExpenseModal({ title, currencySymbol, categories, onClose, onCreate }: AddExpenseModalProps) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsedAmount = Number(amount);
    if (!name.trim() || !Number.isFinite(parsedAmount)) return;
    onCreate(name.trim(), parsedAmount, categoryId || null);
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={handleSubmit} className={styles.modalForm} data-tour="expense-modal-form">
        <label className={styles.modalLabel}>
          Concepto
          <input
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
            <select className={styles.modalInput} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">{UNCATEGORIZED_NAME}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className={styles.modalActions}>
          <ModalCancelButton className={styles.modalCancelButton}>
            Cancelar
          </ModalCancelButton>
          <button type="submit" className={styles.modalPrimaryButton}>
            Agregar
          </button>
        </div>
      </form>
    </Modal>
  );
}
