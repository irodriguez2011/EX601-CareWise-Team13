const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usd0 = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0,
});

/** "$829" for whole dollars, "$12.50" otherwise (same rule as build_message()). */
export function formatMoney(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const n = Number(value);
  return Number.isInteger(n) ? usd0.format(n) : usd2.format(n);
}

/** Rule (lim_a1_v3, ADR-001): history loads up to 3 plan years only. */
export const MAX_HISTORY_YEARS = 3;

/** Wireframe tabs: the donut shows spent or remaining; total is in the bars. */
export const DONUT_TYPES = [
  { value: 'spent', label: 'Spent' },
  { value: 'remaining', label: 'Remaining' },
];

/**
 * Fixed colour per category (colour follows the category, never its rank).
 * Wireframe hues, stepped into the dark-surface lightness band and checked with the
 * dataviz palette validator. "Other" is neutral grey so it can't be confused with
 * Medical devices.
 */
export const CATEGORY_COLORS = {
  Dental: '#E0700E',
  Vision: '#1C9FD2',
  Prescriptions: '#E23A7F',
  'Medical devices': '#8C6EF0',
  'Mental health': '#169C7E',
  'First aid': '#AF8A18',
  Other: '#8B93A7',
};
export const UNKNOWN_CATEGORY_COLOR = '#6B7591';
export const NOT_BUDGETED_COLOR = '#3A4670';

export function colorFor(category) {
  return CATEGORY_COLORS[category] ?? UNKNOWN_CATEGORY_COLOR;
}

/** Bar fill as a percent of its whole, clamped to 0..100 (display geometry only). */
export function percentOf(part, whole) {
  if (!whole || whole <= 0) return 0;
  return Math.max(0, Math.min(100, (part / whole) * 100));
}
