import { formatUsd, toCents } from './money';
import QuantityStepper from './QuantityStepper';

// Planned purchases, the page's "cart" (FR-15, FR-16): each estimated cost (price × quantity),
// the total planned, and Left after plan = Remaining − Total planned (ADR-0003).
// This is the one place a plan is changed: each row's quantity box sets the planned
// quantity (never below 1) and its × removes the row. Product cards only add.
// Earlier plan years are view-only.
export default function PlanPanel({
  budget, purchases, message, pastYear = false,
  busyId = null, pending = {}, rowError = null, onChangeQuantity, onRemove,
}) {
  const left = budget.left_after_plan;
  const isOver = toCents(left) < 0;
  const items = purchases.length === 1 ? '1 item' : `${purchases.length} items`;
  const editable = !pastYear && onChangeQuantity && onRemove;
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
          {purchases.map((p) => {
            const busy = busyId === p.product_id;
            const error = rowError?.productId === p.product_id ? rowError.message : null;
            return (
              <li key={p.product_id} className="products-plan__row">
                <div className="products-plan__line">
                  <p className="products-plan__name">{p.name}</p>
                  <span className="products-plan__cost">{formatUsd(p.estimated_cost)}</span>
                </div>
                {editable ? (
                  <div className="products-plan__line">
                    <span className="muted">{formatUsd(p.price)} each</span>
                    <div className="products-plan__controls">
                      <QuantityStepper name={p.name} value={pending[p.product_id] ?? p.quantity}
                        disabled={busy} onChange={(n) => onChangeQuantity(p.product_id, n)}
                        testId={`plan-qty-${p.product_id}`} />
                      <button type="button" className="products-plan__remove"
                        onClick={() => onRemove(p.product_id)} disabled={busy}
                        aria-label={`Remove ${p.name} from plan`}>×</button>
                    </div>
                  </div>
                ) : (
                  <p className="muted">{formatUsd(p.price)} × {p.quantity}</p>
                )}
                {error && <p className="products-plan__error" role="alert">{error}</p>}
              </li>
            );
          })}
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
