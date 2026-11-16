import { MAX_HISTORY_YEARS, formatMoney } from '../utils/format';

// FR-02: earlier plan years (total, spent, remaining), never more than 3.
export default function HistoryTable({ history }) {
  const rows = (history ?? []).slice(0, MAX_HISTORY_YEARS);
  return (
    <section className="card" aria-label="Balance history">
      <h2>Balance history <span className="muted">(last {MAX_HISTORY_YEARS} years)</span></h2>
      {rows.length === 0 ? (
        <p className="empty">No earlier plan years.</p>
      ) : (
        <table>
          <thead>
            <tr><th scope="col">Year</th><th scope="col">Total</th><th scope="col">Spent</th><th scope="col">Remaining</th></tr>
          </thead>
          <tbody>
            {rows.map((h) => (
              <tr key={h.year}>
                <th scope="row">{h.year}</th>
                <td>{formatMoney(h.total)}</td>
                <td>{formatMoney(h.spent)}</td>
                <td>{formatMoney(h.remaining)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
