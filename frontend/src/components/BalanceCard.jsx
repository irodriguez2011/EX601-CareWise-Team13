import { BALANCE_TYPES, formatMoney } from '../utils/format';

// FR-01: total, spent and remaining for the selected plan year.
// The selected balance type is shown as the headline figure.
export default function BalanceCard({ title, planYear, balance, balanceType = 'remaining' }) {
  if (!balance) {
    return (
      <section className="card" aria-label={title}>
        <h2>{title}</h2>
        <p className="empty">No plan year is active for this account.</p>
      </section>
    );
  }
  const headline = BALANCE_TYPES.find((t) => t.value === balanceType) ?? BALANCE_TYPES[2];
  return (
    <section className="card" aria-label={title}>
      <h2>{title} {planYear ? <span className="muted">({planYear})</span> : null}</h2>
      <p className="headline" data-testid="balance-headline">
        <span className="headline__label">{headline.label}</span>
        <span className="headline__value">{formatMoney(balance[headline.value])}</span>
      </p>
      <dl className="balance-grid">
        {BALANCE_TYPES.map((t) => (
          <div key={t.value} className={t.value === balanceType ? 'selected' : ''}>
            <dt>{t.label}</dt>
            <dd data-testid={`balance-${t.value}`}>{formatMoney(balance[t.value])}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
