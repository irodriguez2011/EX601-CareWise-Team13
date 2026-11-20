import { centsToText, formatUsd, toCents } from './money';

// One eligible product (FR-11) with a quantity stepper and "Add to budget" (FR-14).
// The fit hint uses max_quantity_that_fits from the backend (ADR-0003): it informs,
// it never blocks; planning past the budget is allowed and shows as "over".
// In an earlier plan year (readOnly) the card only shows the product: nothing can be
// added to a closed year.
export default function ProductCard({
  product, quantity, plannedQuantity, leftAfterPlan, busy, readOnly = false,
  onQuantityChange, onAdd,
}) {
  const max = product.max_quantity_that_fits;
  const fits = max === null || quantity <= max;
  const overBy = centsToText(toCents(product.price) * quantity - toCents(leftAfterPlan));
  const name = product.name;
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
        <p className="products-card__planned">✓ In budget × {plannedQuantity}</p>
      )}
      {!readOnly && (
        <>
          <div className="products-card__actions">
            <div className="products-stepper" role="group" aria-label={`Quantity for ${name}`}>
              <button type="button" onClick={() => onQuantityChange(quantity - 1)}
                disabled={quantity <= 1} aria-label={`Decrease quantity of ${name}`}>−</button>
              <span aria-live="polite" data-testid={`qty-${product.product_id}`}>{quantity}</span>
              <button type="button" onClick={() => onQuantityChange(quantity + 1)}
                aria-label={`Increase quantity of ${name}`}>+</button>
            </div>
            <button type="button" className="products-add" onClick={onAdd} disabled={busy}
              aria-label={`Add ${quantity} ${name} to budget`}>
              {busy ? 'Adding…' : plannedQuantity > 0 ? '+ Add more' : '+ Add to budget'}
            </button>
          </div>
          <p className={`products-card__fit ${fits ? 'is-fit' : 'is-over'}`}
            data-testid={`fit-${product.product_id}`}>
            {fits ? 'Fits what is left' : `Over plan by ${formatUsd(overBy)}`}
          </p>
        </>
      )}
    </li>
  );
}
