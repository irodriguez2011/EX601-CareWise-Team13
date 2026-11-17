import { colorFor, formatMoney, percentOf } from '../utils/format';

// FR-05 / DASH-ADR-002: read-only category budgets with their alert flags from the API.
// Nothing is created, stored or acknowledged here: "Edit" and "+ Set up a budget" open the
// Budget setup page (budget slice), which owns every change (FR-06, FR-07).
export default function BudgetList({ budgets, planYear, setupHref, editHref }) {
  const rows = [...(budgets ?? [])].sort((a, b) => b.spent - a.spent);
  return (
    <section className="panel" aria-label="Category budgets">
      <h2 className="panel__title">Category budgets <span className="muted">{planYear}</span></h2>
      {rows.length === 0 ? (
        <p className="empty">No category budgets for this plan year.</p>
      ) : (
        <ul className="budgets">
          {rows.map((b) => (
            <li key={b.budget_id} data-testid={`budget-${b.budget_id}`}
              className={b.exceeded ? 'exceeded' : ''}>
              <div className="budgets__head">
                <span className="budgets__name">
                  <span className="swatch" style={{ background: colorFor(b.category) }} aria-hidden="true" />
                  {b.category}
                </span>
                <span className="budgets__nums">
                  {formatMoney(b.spent)} of {formatMoney(b.amount)} · {formatMoney(b.remaining)} left
                  {editHref && (
                    <a className="budgets__edit" href={editHref(b)}
                      aria-label={`Edit ${b.category} budget`}>Edit</a>
                  )}
                </span>
              </div>
              <div className="track track--budget">
                <div className="fill" data-testid={`budget-fill-${b.budget_id}`}
                  style={{ width: `${percentOf(b.spent, b.amount)}%`, background: b.exceeded ? 'var(--danger)' : colorFor(b.category) }} />
                <span className="tick" data-testid={`budget-tick-${b.budget_id}`}
                  style={{ left: `${percentOf(b.alert_threshold, 100)}%` }}
                  title={`Alert at ${b.alert_threshold}%`} />
              </div>
              {b.exceeded ? (
                <p className="budgets__alert" role="status">⚠ Budget exceeded</p>
              ) : b.threshold_reached ? (
                <p className="budgets__alert" role="status">⚠ Alert: {b.alert_threshold}% threshold reached</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {setupHref ? (
        <a className="setup-budget" href={setupHref}>+ Set up a budget</a>
      ) : (
        <button type="button" className="setup-budget" disabled>+ Set up a budget</button>
      )}
    </section>
  );
}
