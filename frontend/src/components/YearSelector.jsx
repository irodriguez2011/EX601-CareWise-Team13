import { MAX_HISTORY_YEARS } from '../utils/format';

// Plan year picker as a segmented control: the current plan year (if one is active) + up to
// 3 earlier years (FR-02, ADR-001: no custom range). With no active year the history is still
// reachable.
export default function YearSelector({ currentYear, historyYears, selectedYear, onSelect }) {
  const hasCurrent = currentYear !== null && currentYear !== undefined;
  const past = historyYears.filter((y) => y !== currentYear).slice(0, MAX_HISTORY_YEARS);
  const years = hasCurrent ? [currentYear, ...past] : past;
  if (!years.length) return null;
  return (
    <div className="years" role="group" aria-label="Past years">
      <span className="years__label">Plan year</span>
      <div className="years__track">
        {years.map((y) => (
          <button key={y} type="button" aria-pressed={y === selectedYear}
            className={`year ${y === selectedYear ? 'active' : ''}`} onClick={() => onSelect(y)}>
            {y}{hasCurrent && y === currentYear && <small> current</small>}
          </button>
        ))}
      </div>
    </div>
  );
}
