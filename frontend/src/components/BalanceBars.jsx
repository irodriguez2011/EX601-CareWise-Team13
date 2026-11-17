import { formatMoney, percentOf } from '../utils/format';

// FR-01: Spent and Total bars under the notice (wireframe). Remaining is on the donut tab.
// While an earlier year is in its grace period (FR-04), its money stays visible as one line.
// Clicking the Spent bar switches the donut to Spent (same as its Spent tab).
export default function BalanceBars({ balance, graceBalance, showingSpent = false, onShowSpent }) {
  if (!balance) {
    return <p className="empty">No plan year is active for this account.</p>;
  }
  return (
    <section className="balance-bars" aria-label="FSA balance">
      <button type="button" className="balance-bars__row balance-bars__row--button"
        aria-pressed={showingSpent} aria-label={`Spent ${formatMoney(balance.spent)}: show spent by category`}
        onClick={() => onShowSpent?.()}>
        <span className="balance-bars__label">Spent</span>
        <div className="track"><div className="fill fill--spent" data-testid="bar-spent"
          style={{ width: `${percentOf(balance.spent, balance.total)}%` }} /></div>
        <span className="balance-bars__value" data-testid="balance-spent">{formatMoney(balance.spent)}</span>
      </button>
      <div className="balance-bars__row">
        <span className="balance-bars__label">Total</span>
        <div className="track"><div className="fill fill--total" data-testid="bar-total"
          style={{ width: balance.total > 0 ? '100%' : '0%' }} /></div>
        <span className="balance-bars__value" data-testid="balance-total">{formatMoney(balance.total)}</span>
      </div>
      {graceBalance && (
        <p className="balance-bars__grace" data-testid="grace-balance">
          {graceBalance.plan_year} grace period · {formatMoney(graceBalance.remaining)} left
          of {formatMoney(graceBalance.total)}
        </p>
      )}
    </section>
  );
}
