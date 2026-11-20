import { useState } from 'react';
import { DONUT_TYPES, formatMoney, overBudgetText, percentOf } from '../utils/format';
import { NOT_BUDGETED } from '../utils/spending';
import CategoryDonut from './CategoryDonut';
import Icon from './Icon';
import SpendingChart from './SpendingChart';
import Tabs from './Tabs';
import usePersistentState from '../utils/usePersistentState';

const CHART_KEY = 'carewise-spending-chart';

const CHARTS = [
  { value: 'graph', label: 'Graph', icon: 'bars' },
  { value: 'donut', label: 'By category', icon: 'pie' },
];

// The dashboard's spending panel: Spent | Remaining tabs and ONE chart at a time.
// By category (default): the donut. Graph: the number (FSA balance) beside a dot-matrix chart of the plan year, with a category
// filter, month by month. By category: the donut alone, its amount inside the ring.
// balanceType is the Dashboard's (it also drives the budget list), so the tabs report changes up.
export default function SpendingPanel({
  balance, budgets, transactions, planYear, balanceType, onChangeType, today, showToday,
}) {
  // By category (the donut) first; a switch to Graph is remembered in this browser.
  const [chart, setChart] = usePersistentState(CHART_KEY, 'donut');
  const [picked, setPicked] = useState('all');
  const remaining = balanceType === 'remaining';
  const metric = remaining ? 'remaining' : 'spent';

  const list = budgets ?? [];
  const budgetedSpent = list.reduce((sum, b) => sum + b.spent, 0);
  const outside = (balance?.spent ?? 0) - budgetedSpent;
  const options = [
    ...list.map((b) => b.category),
    ...(!remaining && outside > 0.005 ? [NOT_BUDGETED] : []),
  ];
  const category = chart === 'graph' && options.includes(picked) ? picked : 'all';
  const budget = list.find((b) => b.category === category);
  // Planned purchases live in the Products slice's store; /api/dashboard doesn't send them
  // yet, so the chip appears once budgets carry a `planned` total.
  const planned = list.reduce((sum, b) => sum + (Number(b.planned) || 0), 0);

  let value = balance?.[metric];
  let base = balance?.total;
  if (budget) { value = Math.max(0, budget[metric]); base = budget.amount; }
  if (category === NOT_BUDGETED) { value = outside; base = null; }
  // over the budget, or (all categories) over the plan-year total: the bar turns red
  const over = budget ? budget.exceeded : (category === 'all' && balance?.spent > balance?.total);

  return (
    <section className="spending-panel" aria-label="Spending">
      <div className="spending-panel__head">
        <Tabs label="Balance type" tabs={DONUT_TYPES} value={metric} onChange={onChangeType} />
        <div className="spending-panel__tools">
          {planned > 0 && (
            <span className="spending-panel__chip" data-testid="planned-chip">
              <Icon name="cart" />{formatMoney(Math.round(planned * 100) / 100)} planned, not yet spent
            </span>
          )}
          {chart === 'graph' && (
            <label className="spending-panel__select">
              <span className="cw-sr">Category</span>
              <select value={category} onChange={(e) => setPicked(e.target.value)}>
                <option value="all">All categories</option>
                {options.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          )}
          <Tabs label="Chart type" size="sm" tabs={CHARTS} value={chart} onChange={setChart} />
        </div>
      </div>

      {chart === 'donut' ? (
        <div className="spending-panel__body spending-panel__body--one">
          <CategoryDonut budgets={budgets} balance={balance} balanceType={metric} />
        </div>
      ) : (
        <div className="spending-panel__body">
          <section className="spending-panel__number" aria-label="FSA balance">
            <div className="spending-panel__title">
              <span className={`cw-tile ${remaining ? '' : 'cw-tile--neutral'}`} aria-hidden="true">
                <Icon name={remaining ? 'wallet' : 'trend'} />
              </span>
              <h3>{category !== 'all' ? `${category} · ` : ''}{remaining ? 'Remaining' : 'Spent'}</h3>
            </div>
            <p className="spending-panel__value" data-testid={`balance-${metric}`}>{formatMoney(value)}</p>
            <p className="spending-panel__caption" data-testid="balance-caption">
              {base != null ? (
                <>{remaining ? 'left of ' : 'of '}<strong>{formatMoney(base)}</strong>
                  {budget ? ' budgeted' : ` for ${planYear}`}</>
              ) : 'spent outside any budget'}
            </p>
            {base != null && (
              <div className="track" role="progressbar" aria-label={remaining ? 'Remaining' : 'Spent'}
                aria-valuemin={0} aria-valuemax={base} aria-valuenow={value}>
                <div className={`fill ${over ? 'fill--over' : (remaining ? 'fill--total' : 'fill--spent')}`}
                  data-testid="balance-bar" style={{ width: `${percentOf(value, base)}%` }} />
              </div>
            )}
            {budget?.exceeded && (
              <p className="budgets__alert spending-panel__over" role="status">{overBudgetText(budget)}</p>
            )}
          </section>
          <SpendingChart transactions={transactions} view={metric} category={category}
            budgeted={list.map((b) => b.category)} today={today} year={planYear}
            start={budget ? budget.amount : balance?.total} showToday={showToday} />
        </div>
      )}
    </section>
  );
}
