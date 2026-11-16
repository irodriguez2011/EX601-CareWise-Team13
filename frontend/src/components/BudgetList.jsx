import { formatMoney } from '../utils/format';

// FR-05 / DASH-ADR-002: read-only category budgets with their alert flags.
// Nothing is created, stored or acknowledged here; budget setup is another slice.
function status(budget) {
  if (budget.exceeded) return { label: 'Budget exceeded', className: 'badge badge--danger' };
  if (budget.threshold_reached) return { label: 'Threshold reached', className: 'badge badge--warn' };
  return { label: 'On track', className: 'badge badge--ok' };
}

export default function BudgetList({ budgets }) {
  return (
    <section className="card" aria-label="Category budgets">
      <h2>Category budgets</h2>
      {!budgets || budgets.length === 0 ? (
        <p className="empty">No category budgets for this plan year.</p>
      ) : (
        <ul className="budget-list">
          {budgets.map((b) => {
            const s = status(b);
            return (
              <li key={b.budget_id} data-testid={`budget-${b.budget_id}`}>
                <div className="budget-list__head">
                  <span className="budget-list__name">{b.category}</span>
                  <span className={s.className}>{s.label}</span>
                </div>
                <div className="budget-list__nums">
                  <span>Spent {formatMoney(b.spent)} of {formatMoney(b.amount)}</span>
                  <span>Remaining {formatMoney(b.remaining)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
