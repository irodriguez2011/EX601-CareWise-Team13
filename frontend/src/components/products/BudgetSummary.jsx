import { colorFor, percentOf } from '../../utils/format';
import { formatUsd, toCents } from './money';

// Budget header (Screen 3): Budget, Spent, Remaining, Planned, and a bar where the
// orange part is spent (transactions) and the striped blue part is planned.
// Remaining never goes below $0 (DASH-ADR-016); an overspent budget says by how much.
export default function BudgetSummary({ budget, backHref }) {
  const overBy = toCents(budget.over_by) > 0 ? budget.over_by : null;
  const exceeded = Boolean(budget.exceeded) || overBy !== null;
  const amount = toCents(budget.amount);
  const spentPct = percentOf(toCents(budget.spent), amount);
  const plannedPct = Math.min(percentOf(toCents(budget.planned), amount), 100 - spentPct);
  return (
    <section className="panel products-summary" aria-label="Budget summary">
      <h2 className="products-summary__title">
        <span className="swatch" style={{ background: colorFor(budget.category_name) }} aria-hidden="true" />
        {budget.category_name} budget · {budget.year}
      </h2>
      <dl className="products-summary__stats">
        <div><dt>Budget</dt><dd data-testid="stat-budget">{formatUsd(budget.amount)}</dd></div>
        <div><dt>Spent</dt><dd className="is-spent" data-testid="stat-spent">{formatUsd(budget.spent)}</dd></div>
        <div><dt>Remaining</dt><dd className={exceeded ? 'is-over' : 'is-remaining'} data-testid="stat-remaining">{formatUsd(budget.remaining)}</dd></div>
        <div><dt>Planned</dt><dd className="is-planned" data-testid="stat-planned">{formatUsd(budget.planned)}</dd></div>
      </dl>
      <div className="track products-summary__bar" aria-hidden="true">
        <div className="fill fill--spent" style={{ width: `${spentPct}%` }} />
        <div className="products-summary__planned" style={{ left: `${spentPct}%`, width: `${plannedPct}%` }} />
      </div>
      <a className="products-summary__back" href={backHref}>← Back to dashboard</a>
      {exceeded && (
        <p className="products-summary__over" role="status" data-testid="over-budget">
          ⚠ {overBy ? `Over budget by ${formatUsd(overBy)}.` : 'Budget exceeded.'} Anything you plan
          here adds to the overspend.
        </p>
      )}
    </section>
  );
}
