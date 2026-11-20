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

/**
 * "Left" is never shown below $0 (DASH-ADR-016): an overspent budget shows $0 left plus an
 * explicit "over by" alert. The backend already floors it; this keeps the page safe anyway.
 */
export function formatLeft(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return formatMoney(value);
  return formatMoney(Math.max(0, Number(value)));
}

/** "⚠ Over budget by $350" when the backend sends over_by, else "⚠ Budget exceeded". */
export function overBudgetText(budget) {
  const over = Number(budget?.over_by);
  return over > 0 ? `⚠ Over budget by ${formatMoney(over)}` : '⚠ Budget exceeded';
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
 * The design system's cat-* tokens (src/tokens.css): each has a light and a dark value, so
 * the colours follow the theme. Checked with the dataviz palette validator. "Other" is neutral grey so it can't be confused with
 * Medical devices.
 */
export const CATEGORY_COLORS = {
  Dental: 'var(--cat-dental)',
  Vision: 'var(--cat-vision)',
  Prescriptions: 'var(--cat-rx)',
  'Medical devices': 'var(--cat-devices)',
  'Mental health': 'var(--cat-mental)',
  'First aid': 'var(--cat-firstaid)',
  Other: 'var(--cat-other)',
};
export const UNKNOWN_CATEGORY_COLOR = 'var(--cat-other)';
export const NOT_BUDGETED_COLOR = 'var(--cat-none)';

/** Line icon per category (src/components/Icon.jsx). */
export const CATEGORY_ICONS = {
  Dental: 'smile',
  Vision: 'glasses',
  Prescriptions: 'pill',
  'Medical devices': 'package',
  'Mental health': 'brain',
  'First aid': 'firstaid',
  Other: 'package',
};
export function iconFor(category) {
  return CATEGORY_ICONS[category] ?? 'package';
}

export function colorFor(category) {
  return CATEGORY_COLORS[category] ?? UNKNOWN_CATEGORY_COLOR;
}

/** Bar fill as a percent of its whole, clamped to 0..100 (display geometry only). */
export function percentOf(part, whole) {
  if (!whole || whole <= 0) return 0;
  return Math.max(0, Math.min(100, (part / whole) * 100));
}
