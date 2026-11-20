import { useState } from 'react';
import { centsToText, formatUsd, toCents } from './money';
import { fsaStoreSearchUrl, productPhoto } from './productMedia';
import QuantityStepper from './QuantityStepper';

// One eligible product (FR-11). Every card looks the same: a quantity box (− / type / +),
// "+ Add to budget" (FR-14) and the fit hint. The fit hint uses max_quantity_that_fits
// from the backend (ADR-0003): it informs, it never blocks; planning past the budget is
// allowed and shows as "over". A product already in the plan also shows
// "✓ In your plan × n"; adding it again adds that many on top (A2 D2).
// Setting an exact quantity and removing are done in the Planned purchases panel (FR-16).
// An earlier plan year (readOnly) only shows the product.
// Each card shows a stock photo of the product type and a "Find on FSA Store" search link
// that opens in a new tab; CareWise plans, it does not sell (PRODUCTS-ADR-0004).
export default function ProductCard({
  product, quantity, plannedQuantity, leftAfterPlan, busy, error, readOnly = false,
  onQuantityChange, onAdd,
}) {
  const name = product.name;
  const [photoFailed, setPhotoFailed] = useState(false);   // file missing or broken
  const photo = photoFailed ? null : productPhoto(product.product_id);
  const max = product.max_quantity_that_fits;
  const fits = max === null || quantity <= max;
  const overBy = centsToText(toCents(product.price) * quantity - toCents(leftAfterPlan));
  return (
    <li className="products-card">
      <div className="products-card__media">
        {photo ? (
          // Decorative: a stock photo of the product type; the name right below says what it is.
          // If it can't load, the placeholder below shows instead of a broken-image icon.
          <img className="products-card__image products-card__photo" src={photo} alt=""
            loading="lazy" width="480" height="320" data-testid={`photo-${product.product_id}`}
            onError={() => setPhotoFailed(true)} />
        ) : (
          <div className="products-card__image" aria-hidden="true">image</div>
        )}
        {plannedQuantity > 0 && (
          <p className="products-card__planned">✓ In your plan × {plannedQuantity}</p>
        )}
      </div>
      <div className="products-card__body">
        <h3 className="products-card__name">{name}</h3>
        <p className="products-card__desc">{product.description}</p>
        <div className="products-card__row">
          <span className="products-card__price">{formatUsd(product.price)}</span>
          <span className="products-badge">✓ FSA eligible</span>
        </div>
      </div>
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
        </>
      )}
      <div className="products-card__foot">
        {!readOnly && (
          <p className={`products-card__fit ${fits ? 'is-fit' : 'is-over'}`}
            data-testid={`fit-${product.product_id}`}>
            {fits ? 'Fits what is left' : `Over plan by ${formatUsd(overBy)}`}
          </p>
        )}
        <a className="products-card__store" href={fsaStoreSearchUrl(name)}
          target="_blank" rel="noopener noreferrer"
          aria-label={`Find ${name} on FSA Store (opens in a new tab)`}>
          FSA Store <span aria-hidden="true">↗</span>
        </a>
      </div>
    </li>
  );
}
