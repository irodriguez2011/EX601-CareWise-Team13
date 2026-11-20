import { MAX_HISTORY_YEARS } from '../utils/format';

// Plan year picker: the current plan year (if one is active) + up to 3 earlier years
// (FR-02, ADR-001: no custom range). With no active year the history is still reachable.
export default function PlanYearSelect({ currentYear, historyYears, selectedYear, onSelect }) {
  const hasCurrent = currentYear !== null && currentYear !== undefined;
  const past = historyYears.filter((y) => y !== currentYear).slice(0, MAX_HISTORY_YEARS);
  const years = hasCurrent ? [currentYear, ...past] : past;
  if (!years.length) return null;
  const value = years.includes(selectedYear) ? selectedYear : '';
  return (
    <label className="account-select">
      <span>Plan year</span>
      <select value={value} onChange={(e) => onSelect(Number(e.target.value))}>
        {value === '' && <option value="" disabled>Choose a year</option>}
        {years.map((y) => (
          <option key={y} value={y}>{y}{hasCurrent && y === currentYear ? ' (current)' : ''}</option>
        ))}
      </select>
    </label>
  );
}
