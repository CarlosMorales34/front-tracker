export type WeightUnit = 'lbs' | 'kg';

// The training module records weights in pounds only.
export const WEIGHT_UNIT: WeightUnit = 'lbs';

export function weightStep(unit: WeightUnit): number {
  return unit === 'kg' ? 2.5 : 5;
}

export const WEIGHT_STEP = weightStep(WEIGHT_UNIT);

// The value a + or - button leaves in a text field.
export function stepValue(value: string, delta: number, min: number): string {
  if (value.trim() === '' || !Number.isFinite(Number(value))) {
    return delta > 0 ? String(Math.max(delta, min)) : '';
  }
  return String(Math.max(min, Math.round((Number(value) + delta) * 100) / 100));
}
