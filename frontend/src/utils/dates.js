// Plan-year dates arrive as ISO strings (yyyy-mm-dd). Read and shown in UTC so the
// reader's time zone can never move a date by a day.
const toUtc = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const long = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "Dec 31, 2026" */
export function formatDate(iso) {
  return long.format(toUtc(iso));
}

/** "Jan 1 – Dec 31, 2026" (both years shown when they differ) */
export function formatRange(start, end) {
  if (!start || !end) return '';
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${sameYear ? short.format(toUtc(start)) : formatDate(start)} – ${formatDate(end)}`;
}

/** Whole days from one ISO date to another (negative when `to` is earlier). */
export function daysBetween(from, to) {
  return Math.round((toUtc(to) - toUtc(from)) / 864e5);
}

/** Today as yyyy-mm-dd: ?as_of= when the page has one (demos), otherwise the local date. */
export function todayIso(asOf) {
  return asOf ?? new Date().toLocaleDateString('en-CA');
}
