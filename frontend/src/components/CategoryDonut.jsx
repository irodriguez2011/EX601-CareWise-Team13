import { useState } from 'react';
import { DONUT_TYPES, NOT_BUDGETED_COLOR, colorFor, formatMoney } from '../utils/format';

const SIZE = 240;
const STROKE = 40;
const R = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * R;
const GAP = 2; // 2px surface gap between segments

/**
 * Segments come straight from the API: each budget's spent or remaining amount. The centre
 * figure is the account's balance.spent / balance.remaining. Money outside any budget is a
 * "Not budgeted" segment so the ring adds up to the centre figure.
 */
export function buildSegments(budgets, balance, metric) {
  const sorted = [...(budgets ?? [])].sort((a, b) => b.spent - a.spent);
  const segments = sorted
    .map((b) => ({ key: b.budget_id, label: b.category, value: Math.max(0, b[metric]), color: colorFor(b.category) }));
  const budgeted = segments.reduce((sum, s) => sum + s.value, 0);
  const outside = (balance?.[metric] ?? 0) - budgeted;
  if (outside > 0.005) {
    segments.push({ key: 'not-budgeted', label: 'Not budgeted', value: outside, color: NOT_BUDGETED_COLOR });
  }
  return segments;
}

export default function CategoryDonut({ budgets, balance, balanceType, onChangeType }) {
  const metric = balanceType === 'remaining' ? 'remaining' : 'spent';
  const [active, setActive] = useState(null);
  const segments = buildSegments(budgets, balance, metric);
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const count = (budgets ?? []).length;

  let offset = 0;
  const arcs = segments.filter((s) => s.value > 0).map((s) => {
    const len = (s.value / total) * CIRC;
    const arc = { ...s, dash: Math.max(0, len - GAP), offset };
    offset += len;
    return arc;
  });
  const activeSeg = segments.find((s) => s.key === active);

  return (
    <section className="panel" aria-label="Spending by category">
      <div className="tabs" role="tablist" aria-label="Balance type">
        {DONUT_TYPES.map((t) => (
          <button key={t.value} type="button" role="tab" aria-selected={metric === t.value}
            className={`tab ${metric === t.value ? 'active' : ''}`} onClick={() => onChangeType(t.value)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="donut">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img"
          aria-label={`${formatMoney(balance?.[metric])} ${metric} in ${count} categories`}>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--track)" strokeWidth={STROKE} />
          <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
            {arcs.map((a) => (
              <circle key={a.key} data-testid={`segment-${a.key}`} cx={SIZE / 2} cy={SIZE / 2} r={R}
                fill="none" stroke={a.color} strokeWidth={active === a.key ? STROKE + 6 : STROKE}
                strokeDasharray={`${a.dash} ${CIRC - a.dash}`} strokeDashoffset={-a.offset}
                onMouseEnter={() => setActive(a.key)} onMouseLeave={() => setActive(null)}>
                <title>{`${a.label}: ${formatMoney(a.value)}`}</title>
              </circle>
            ))}
          </g>
        </svg>
        <div className="donut__center">
          {activeSeg ? (
            <>
              <span className="donut__value">{formatMoney(activeSeg.value)}</span>
              <span className="donut__caption">{activeSeg.label}</span>
            </>
          ) : (
            <>
              <span className="donut__value" data-testid="donut-total">{formatMoney(balance?.[metric])}</span>
              <span className="donut__caption">{metric} in {count} {count === 1 ? 'category' : 'categories'}</span>
            </>
          )}
        </div>
      </div>

      <ul className="legend">
        {segments.map((s) => (
          <li key={s.key} data-testid={`legend-${s.key}`}
            onMouseEnter={() => setActive(s.key)} onMouseLeave={() => setActive(null)}>
            <span className="swatch" style={{ background: s.color }} aria-hidden="true" />
            <span className="legend__label">{s.label}</span>
            <span className="legend__value">{formatMoney(s.value)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
