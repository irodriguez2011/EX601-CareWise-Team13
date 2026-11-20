import { centsToText, formatUsd, toCents } from './money';
import QuantityStepper from './QuantityStepper';

// One eligible product (FR-11). Every card looks the same: a quantity box (− / type / +),
// "+ Add to budget" (FR-14) and the fit hint. The fit hint uses max_quantity_that_fits
// from the backend (ADR-0003): it informs, it never blocks; planning past the budget is
// allowed and shows as "over". A product already in the plan also shows
// "✓ In your plan × n"; adding it again adds that many on top (A2 D2).
// Setting an exact quantity and removing are done in the Planned purchases panel (FR-16).
// An earlier plan year (readOnly) only shows the product.
export default function ProductCard({
  product, quantity, plannedQuantity, leftAfterPlan, busy, error, readOnly = false,
  onQuantityChange, onAdd,
}) {
  const name = product.name;
  const max = product.max_quantity_that_fits;
  const fits = max === null || quantity <= max;
  const overBy = centsToText(toCents(product.price) * quantity - toCents(leftAfterPlan));
  return (
    <li className="products-card">
      <div className="products-card__image" aria-hidden="true">image</div>
      <h3 className="products-card__name">{name}</h3>
      <p className="products-card__desc">{product.description}</p>
      <div className="products-card__row">
        <span className="products-card__price">{formatUsd(product.price)}</span>
        <span className="products-badge">✓ FSA eligible</span>
      </div>
      {plannedQuantity > 0 && (
        <p className="products-card__planned">✓ In your plan × {plannedQuantity}</p>
      )}
      {!readOnly && (
        <>
          <div className="products-card__actions">
            <QuantityStepper name={name} value={quantity} live disabled={busy}
              onChange={onQuantityChange} testId={`qty-${product.product_id}`} />
            <button type="button" className="products-add" onClick={onAdd} disabled={busy}
              aria-label={`Add ${quantity} ${name} to budget`}>
              {busy ? 'Adding…' : '+ Add to budget'}
            </button>
          </div>
          {error && <p className="products-card__error" role="alert">{error}</p>}
          <p className={`products-card__fit ${fits ? 'is-fit' : 'is-over'}`}
            data-testid={`fit-${product.product_id}`}>
            {fits ? 'Fits what is left' : `Over plan by ${formatUsd(overBy)}`}
          </p>
        </>
      )}
    </li>
  );
}
