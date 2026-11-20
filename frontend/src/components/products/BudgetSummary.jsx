import { colorFor, iconFor, percentOf } from '../../utils/format';
import Icon from '../Icon';
import { formatUsd, toCents } from './money';

// The budget being planned (Screen 3), at the top of the side column above the plan: its
// name and year, a bar where the dark part is spent (transactions) and the striped part is
// planned, then Budget, Spent, Remaining and Planned. Remaining never goes below $0 (DASH-ADR-016); an overspent budget says by how much.
export default function BudgetSummary({ budget }) {
  const overBy = toCents(budget.over_by) > 0 ? budget.over_by : null;
  const exceeded = Boolean(budget.exceeded) || overBy !== null;
  const amount = toCents(budget.amount);
  const spentPct = percentOf(toCents(budget.spent), amount);
  const plannedPct = Math.min(percentOf(toCents(budget.planned), amount), 100 - spentPct);
  return (
    <section className="panel products-summary" aria-label="Budget summary">
      <div className="products-summary__head">
        <span className="budgets__icon products-summary__icon" style={{ color: colorFor(budget.category_name) }}
          aria-hidden="true">
          <Icon name={iconFor(budget.category_name)} />
        </span>
        <div className="products-summary__heading">
          <h2 className="products-summary__title" aria-label={`${budget.category_name} budget · ${budget.year}`}>
            {budget.category_name} budget
          </h2>
          <p className="products-summary__sub">{budget.year} plan year</p>
        </div>
        {exceeded && <span className="cw-badge cw-badge--exceeded">Exceeded</span>}
      </div>
      <div className="products-summary__barbox">
        <div className="track products-summary__bar" aria-hidden="true">
          <div className="fill fill--spent" style={{ width: `${spentPct}%` }} />
          <div className="products-summary__planned" style={{ left: `${spentPct}%`, width: `${plannedPct}%` }} />
        </div>
        <p className="products-summary__legend" aria-hidden="true">
          <span><i className="is-spent" />Spent</span>
          <span><i className="is-planned" />Planned</span>
          <span className="products-summary__of">{Math.round(spentPct + plannedPct)}% used</span>
        </p>
      </div>
      <dl className="products-summary__stats">
        <div><dt>Budget</dt><dd data-testid="stat-budget">{formatUsd(budget.amount)}</dd></div>
        <div><dt>Spent</dt><dd className="is-spent" data-testid="stat-spent">{formatUsd(budget.spent)}</dd></div>
        <div className={exceeded ? 'is-over' : 'is-remaining'}>
          <dt>Remaining</dt>
          <dd className={exceeded ? 'is-over' : 'is-remaining'} data-testid="stat-remaining">{formatUsd(budget.remaining)}</dd>
        </div>
        <div><dt>Planned</dt><dd className="is-planned" data-testid="stat-planned">{formatUsd(budget.planned)}</dd></div>
      </dl>
      {exceeded && (
        <p className="products-summary__over" role="status" data-testid="over-budget">
          ⚠ {overBy ? `Over budget by ${formatUsd(overBy)}.` : 'Budget exceeded.'} Anything you plan
          here adds to the overspend.
        </p>
      )}
    </section>
  );
}
