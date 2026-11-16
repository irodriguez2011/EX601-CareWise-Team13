import { BALANCE_TYPES } from '../utils/format';

// Dashboard.balanceType: total, spent or remaining.
export default function BalanceTypeSelector({ value, onChange }) {
  return (
    <fieldset className="balance-type">
      <legend>Balance type</legend>
      {BALANCE_TYPES.map((t) => (
        <label key={t.value} className={value === t.value ? 'active' : ''}>
          <input
            type="radio"
            name="balance-type"
            value={t.value}
            checked={value === t.value}
            onChange={() => onChange(t.value)}
          />
          {t.label}
        </label>
      ))}
    </fieldset>
  );
}
