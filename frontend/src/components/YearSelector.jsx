// Dashboard.selectedYear: the current plan year plus up to 3 history years (no custom date range, ADR-001).
export default function YearSelector({ years, selectedYear, onSelect }) {
  if (!years.length) return null;
  return (
    <label className="field">
      <span>Plan year</span>
      <select value={selectedYear ?? ''} onChange={(e) => onSelect(Number(e.target.value))}>
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </label>
  );
}
