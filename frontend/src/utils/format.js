const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return usd.format(Number(value));
}

export const BALANCE_TYPES = [
  { value: 'total', label: 'Total' },
  { value: 'spent', label: 'Spent' },
  { value: 'remaining', label: 'Remaining' },
];

/** Rule (lim_a1_v3, ADR-001): history loads up to 3 plan years only. */
export const MAX_HISTORY_YEARS = 3;
