'use client';

import { EditableMoneyRow } from '../../../shared/components/ui/EditableMoneyRow';
import { DailyExpense, ExpenseCategory } from '../types/expenses.types';
import { UNCATEGORIZED_NAME } from '../utils/charts';
import styles from './expenses.module.css';

interface DailyExpenseRowProps {
  expense: DailyExpense;
  // Vacío = sin selector (aún no hay categorías).
  categories: ExpenseCategory[];
  onNameCommit: (name: string) => void;
  onAmountCommit: (amount: number) => void;
  onCategoryCommit: (categoryId: string | null) => void;
  onDelete: () => void;
}

export function DailyExpenseRow({
  expense,
  categories,
  onNameCommit,
  onAmountCommit,
  onCategoryCommit,
  onDelete,
}: DailyExpenseRowProps) {
  return (
    <div className={styles.dailyRow} data-tour="gastos-daily-row">
      <EditableMoneyRow
        name={expense.name}
        amount={expense.amount}
        onNameCommit={onNameCommit}
        onAmountCommit={onAmountCommit}
        onDelete={onDelete}
      />
      {categories.length > 0 && (
        <select
          className={styles.categorySelect}
          value={expense.categoryId ?? ''}
          onChange={(event) => onCategoryCommit(event.target.value || null)}
          aria-label={`Categoría de ${expense.name}`}
        >
          <option value="">{UNCATEGORIZED_NAME}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
