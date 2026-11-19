import { DONUT_TYPES, colorFor, formatLeft, formatMoney, overBudgetText, percentOf } from '../utils/format';

// Shopping bag (the "Eligible Products" link); decorative, the link carries the name.
function ShoppingBagIcon() {
  return (
    <svg className="budgets__products-icon" viewBox="0 0 24 24" width="16" height="16" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 7h12l1 13H5L6 7z" />
      <path d="M9 10V6a3 3 0 0 1 6 0v4" />
    </svg>
  );
}

// FR-05 / DASH-ADR-002: read-only category budgets with their alert flags from the API.
// Nothing is created, stored or acknowledged here: "Edit" and "+ Set up a budget" open the
// Budget setup page (budget slice), which owns every change (FR-06, FR-07).
// productsHref is given only while the donut shows Remaining for the current plan year; then a
// budget with money left gets an "Eligible Products" link to the Products page for it.
// categoryHref follows the same rule as productsHref (Remaining view, current plan year):
// then the name of each budget with money left also links to its Products page.
// balanceType / onChangeType: a small Spent | Remaining switch under the title. It is the same
// setting as the donut tabs (Dashboard owns it), so switching either one switches both.
export default function BudgetList({
  budgets, planYear, setupHref, editHref, productsHref, categoryHref, balanceType, onChangeType,
}) {
  const rows = [...(budgets ?? [])].sort((a, b) => b.spent - a.spent);
  return (
    <section className="panel" aria-label="Category budgets">
      <h2 className="panel__title">Category budgets <span className="muted">{planYear}</span></h2>
      {onChangeType && (
        <div className="view-switch" role="group" aria-label="Budget view">
          {DONUT_TYPES.map((t) => (
            <button key={t.value} type="button" aria-pressed={balanceType === t.value}
              className={`view-switch__option ${balanceType === t.value ? 'active' : ''}`}
              onClick={() => onChangeType(t.value)}>
              {t.label}
            </button>
          ))}
        </div>
      )}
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
                  {categoryHref && b.remaining > 0 ? (
                    <a className="budgets__name-link" href={categoryHref(b)}
                      title={`See eligible ${b.category.toLowerCase()} products`}>{b.category}</a>
                  ) : b.category}
                </span>
                <span className="budgets__nums">
                  {formatMoney(b.spent)} of {formatMoney(b.amount)} ·{' '}
                  <span className={b.exceeded ? 'budgets__left is-over' : 'budgets__left'}>
                    {formatLeft(b.remaining)} left
                  </span>
                  {productsHref && b.remaining > 0 && (
                    <a className="budgets__products" href={productsHref(b)}
                      aria-label={`Eligible Products for ${b.category}`}>
                      <ShoppingBagIcon />
                      <span className="budgets__tooltip" role="tooltip" aria-hidden="true">Shop eligible products</span>
                    </a>
                  )}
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
                <p className="budgets__alert" role="status">{overBudgetText(b)}</p>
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
