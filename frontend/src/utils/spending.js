/**
 * Spending over a plan year, per week (52) or per month (12), for the dot-matrix chart.
 * Built only from real transactions up to `today`; later periods are null ("not yet").
 * Plan years run Jan 1 – Dec 31 (the data's FDX plan years), so periods are calendar ones.
 */
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const NOT_BUDGETED = 'Not budgeted';

/** 0-based day of the year of an ISO date (yyyy-mm-dd), in UTC so time zones can't shift it. */
export function dayOfYear(iso) {
  const d = Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return Math.floor((d - Date.UTC(Number(iso.slice(0, 4)), 0, 1)) / 864e5);
}

export function periodOf(iso, range) {
  return range === 'monthly' ? Number(iso.slice(5, 7)) - 1 : Math.min(51, Math.floor(dayOfYear(iso) / 7));
}

/**
 * view 'spent': money spent in each period. view 'remaining': what is left at the end of each
 * period, starting from `start` (the plan-year total or the budget amount), never below 0.
 * category: 'all', a category name, or NOT_BUDGETED (every category without a budget).
 */
export function spendingSeries({ transactions, range, category = 'all', budgeted = [], view, today, start = 0 }) {
  const n = range === 'monthly' ? 12 : 52;
  const now = periodOf(today, range);
  const spent = new Array(n).fill(0);
  (transactions ?? []).forEach((t) => {
    if (category === NOT_BUDGETED) { if (budgeted.includes(t.category)) return; }
    else if (category !== 'all' && t.category !== category) return;
    if (t.date > today) return;
    spent[periodOf(t.date, range)] += Number(t.amount);
  });
  if (view !== 'remaining') return { values: spent.map((v, i) => (i <= now ? v : null)), today: now, n };
  let left = Number(start) || 0;
  return {
    values: spent.map((v, i) => { left -= v; return i <= now ? Math.max(0, left) : null; }),
    today: now,
    n,
  };
}

/** Axis top split into four even "nice" steps (1, 2, 2.5 or 5 × 10^k) that cover max. */
export function niceSteps(max) {
  const raw = Math.max(1, max) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((v) => v >= raw);
  return { step, top: step * 4 };
}
