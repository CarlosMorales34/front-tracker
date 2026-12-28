import { sanitizeDecimal, sanitizeInt } from '../../../shared/lib/numeric-input';
import { stepValue } from '../utils/steppers';
import styles from './training.module.css';

interface StepperProps {
  // Completes the accessible names: "Subir <label>".
  label: string;
  value: string;
  step: number;
  min: number;
  decimal?: boolean;
  onChange: (value: string) => void;
}

export function Stepper({ label, value, step, min, decimal = false, onChange }: StepperProps) {
  return (
    <div className={styles.stepper}>
      <button type="button" aria-label={`Bajar ${label}`} onClick={() => onChange(stepValue(value, -step, min))}>
        −
      </button>
      <input
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        aria-label={`${label.charAt(0).toUpperCase()}${label.slice(1)}`}
        value={value}
        onChange={(event) => onChange(decimal ? sanitizeDecimal(event.target.value) : sanitizeInt(event.target.value))}
      />
      <button type="button" aria-label={`Subir ${label}`} onClick={() => onChange(stepValue(value, step, min))}>
        +
      </button>
    </div>
  );
}
