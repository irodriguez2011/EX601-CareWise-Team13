import { formatUsd, toCents } from './money';

// Planned purchases (FR-15): each estimated cost (price × quantity), the total planned,
// and Left after plan = Remaining − Total planned (ADR-0003). Changing or removing a
// planned purchase (FR-16) is not part of the MVP.
export default function PlanPanel({ budget, purchases, message, pastYear = false }) {
  const left = budget.left_after_plan;
  const isOver = toCents(left) < 0;
  const items = purchases.length === 1 ? '1 item' : `${purchases.length} items`;
  return (
    <section className="panel products-plan" aria-label="Planned purchases">
      <h2 className="panel__title">
        Planned purchases <span className="muted">{budget.category_name} · {items}</span>
      </h2>
      {purchases.length === 0 ? (
        <p className="empty">
          {pastYear ? 'Nothing was planned for this year.'
            : 'Nothing planned yet. Add a product to start your plan.'}
        </p>
      ) : (
        <ul className="products-plan__list">
          {purchases.map((p) => (
            <li key={p.product_id}>
              <div>
                <p className="products-plan__name">{p.name}</p>
                <p className="muted">{formatUsd(p.price)} × {p.quantity}</p>
              </div>
              <span className="products-plan__cost">{formatUsd(p.estimated_cost)}</span>
            </li>
          ))}
        </ul>
      )}
      {message && <p className="products-plan__message" role="status">{message}</p>}
      <dl className="products-plan__totals">
        <div><dt>Remaining in budget</dt><dd>{formatUsd(budget.remaining)}</dd></div>
        <div><dt>Total planned</dt><dd data-testid="total-planned">{formatUsd(budget.planned)}</dd></div>
        <div className="products-plan__left">
          <dt>{isOver ? 'Over budget after plan' : 'Left after plan'}</dt>
          <dd className={isOver ? 'is-over' : ''} data-testid="left-after-plan">
            {isOver ? formatUsd(String(-Number(left))) : formatUsd(left)}
          </dd>
        </div>
      </dl>
      {pastYear && (
        <p className="products-past-note" role="note">
          {budget.year} is a past plan year, shown for reference. Planning is only for the
          current year.
        </p>
      )}
    </section>
  );
}
