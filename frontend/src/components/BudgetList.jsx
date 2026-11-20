import { useState } from 'react';
import {
  DONUT_TYPES, colorFor, formatLeft, formatMoney, iconFor, overBudgetText, percentOf,
} from '../utils/format';
import Icon from './Icon';

const STATUS = {
  ontrack: 'On track',
  alert: 'Alert',
  exceeded: 'Exceeded',
};
const statusOf = (b) => (b.exceeded ? 'exceeded' : b.threshold_reached ? 'alert' : 'ontrack');
const usedPct = (b) => (b.amount > 0 ? Math.round((b.spent / b.amount) * 100) : 0);

// Categories with spending but no budget, largest first (from the plan year's transactions).
function unbudgetedCategories(transactions, budgets) {
  const budgeted = new Set(budgets.map((b) => b.category));
  const totals = {};
  (transactions ?? []).forEach((t) => {
    if (!budgeted.has(t.category)) totals[t.category] = (totals[t.category] ?? 0) + Number(t.amount);
  });
  return Object.entries(totals).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

// FR-05 / DASH-ADR-002: read-only category budgets with their alert flags from the API.
// Nothing is created, stored or acknowledged here: "Edit", "Manage" and "+ Set up a budget"
// open the Budget setup page (budget slice), which owns every change (FR-06, FR-07).
// productsHref is given only while the view is Remaining for the current plan year; then a
// budget with money left gets an "Eligible Products" link to the Products page for it.
// categoryHref follows the same rule: then the name of each budget with money left also links.
// balanceType / onChangeType: the Spent | Remaining switch, shared with the spending panel.
export default function BudgetList({
  budgets, planYear, setupHref, editHref, productsHref, categoryHref, balanceType, onChangeType,
  balance, transactions,
}) {
  const [sort, setSort] = useState('spent');
  const list = budgets ?? [];
  const rows = [...list].sort((a, b) => (sort === 'used'
    ? usedPct(b) - usedPct(a) || b.spent - a.spent
    : b.spent - a.spent));
  const outside = (balance?.spent ?? 0) - list.reduce((sum, b) => sum + b.spent, 0);
  const others = outside > 0.005 ? unbudgetedCategories(transactions, list) : [];

  return (
    <section className="panel budget-panel" aria-label="Category budgets">
      <div className="budget-panel__head">
        <h2 className="panel__title">Category budgets <span className="muted">{planYear}</span></h2>
        <div className="budget-panel__tools">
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
          {rows.length > 1 && (
            <button type="button" className="cw-btn cw-btn--sm"
              onClick={() => setSort((s) => (s === 'used' ? 'spent' : 'used'))}>
              <Icon name="sort" />Sort: {sort === 'used' ? '% used' : 'Most spent'}
            </button>
          )}
          {setupHref && <a className="cw-btn cw-btn--sm" href={setupHref}>Manage</a>}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="empty">No category budgets for this plan year.</p>
      ) : (
        <div className="budget-table__scroll">
          <table className="budget-table">
            <caption className="cw-sr">Category budgets {planYear}</caption>
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Status</th>
                <th scope="col" className="r">Spent</th>
                <th scope="col" className="r">Budget</th>
                <th scope="col">% used</th>
                <th scope="col" className="r">Left</th>
                <th scope="col"><span className="cw-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => {
                const status = statusOf(b);
                return (
                  <tr key={b.budget_id} data-testid={`budget-${b.budget_id}`}
                    className={b.exceeded ? 'exceeded' : undefined}>
                    <th scope="row" className="bt-name">
                      <span className="budgets__name">
                        <span className="budgets__icon" style={{ color: colorFor(b.category) }} aria-hidden="true">
                          <Icon name={iconFor(b.category)} />
                        </span>
                        {categoryHref && b.remaining > 0 ? (
                          <a className="budgets__name-link" href={categoryHref(b)}
                            title={`See eligible ${b.category.toLowerCase()} products`}>{b.category}</a>
                        ) : b.category}
                      </span>
                    </th>
                    <td className="bt-status">
                      <span className={`cw-badge cw-badge--${status}`}>{STATUS[status]}</span>
                      {b.exceeded ? (
                        <span className="budgets__alert cw-sr" role="status">{overBudgetText(b)}</span>
                      ) : b.threshold_reached ? (
                        <span className="budgets__alert cw-sr" role="status">⚠ Alert: {b.alert_threshold}% threshold reached</span>
                      ) : null}
                    </td>
                    <td className="r bt-spent" data-label="Spent" data-testid={`spent-${b.budget_id}`}>{formatMoney(b.spent)}</td>
                    <td className="r bt-amount" data-label="Budget" data-testid={`amount-${b.budget_id}`}>{formatMoney(b.amount)}</td>
                    <td className="bt-used">
                      <span className="budgets__used">
                        <span className="track track--budget">
                          <span className="fill" data-testid={`budget-fill-${b.budget_id}`}
                            style={{ width: `${percentOf(b.spent, b.amount)}%`,
                              background: b.exceeded ? 'var(--danger-fill)'
                                : b.threshold_reached ? 'var(--warning-fill)' : colorFor(b.category) }} />
                          <span className="tick" data-testid={`budget-tick-${b.budget_id}`}
                            style={{ left: `${percentOf(b.alert_threshold, 100)}%` }}
                            title={`Alert at ${b.alert_threshold}%`} />
                        </span>
                        <span className="budgets__pct">{usedPct(b)}%</span>
                      </span>
                    </td>
                    <td className="r bt-left" data-label="Left">
                      <span className={b.exceeded ? 'budgets__left is-over' : 'budgets__left'}
                        data-testid={`left-${b.budget_id}`}>
                        {formatLeft(b.remaining)}
                      </span>
                      {Number(b.over_by) > 0 && <span className="budgets__over">{formatMoney(b.over_by)} over</span>}
                    </td>
                    <td className="budgets__actions bt-actions">
                      {productsHref && b.remaining > 0 && (
                        <a className="budgets__products" href={productsHref(b)}
                          aria-label={`Eligible Products for ${b.category}`}>
                          <Icon name="products" />
                          <span className="budgets__tooltip" role="tooltip" aria-hidden="true">Shop eligible products</span>
                        </a>
                      )}
                      {editHref && (
                        <a className="budgets__edit" href={editHref(b)}
                          aria-label={`Edit ${b.category} budget`}><Icon name="pencil" />Edit</a>
                      )}
                    </td>
                  </tr>
                );
              })}
              {others.length > 0 && (
                <tr className="budget-table__unbudgeted" data-testid="not-budgeted">
                  <td colSpan={6} className="bt-note">Not budgeted: {others.join(', ')}</td>
                  <td className="r bt-total"><strong>{formatMoney(Math.round(outside * 100) / 100)}</strong> spent</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {setupHref ? (
        <a className="setup-budget" href={setupHref}>+ Set up a budget</a>
      ) : (
        <button type="button" className="setup-budget" disabled>+ Set up a budget</button>
      )}
    </section>
  );
}
