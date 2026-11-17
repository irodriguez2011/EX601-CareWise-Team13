// Money helpers for the Products page. The backend sends exact text ("42.03"); the page
// only formats it and does whole-cent arithmetic for the "over plan by" hint.

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** "$1,234.50": always two decimals, like the wireframe. */
export function formatUsd(text) {
  if (text === null || text === undefined || Number.isNaN(Number(text))) return '—';
  return usd.format(Number(text));
}

/** "42.03" -> 4203 (integer cents, so no float drift). */
export function toCents(text) {
  return Math.round(Number(text) * 100);
}

export function centsToText(cents) {
  return (cents / 100).toFixed(2);
}
