// FR-01: "As a user, I can select ... my linked FSA account".
export default function AccountSelector({ accounts, selectedId, onSelect }) {
  if (!accounts.length) {
    return <p className="empty">No linked FSA account found.</p>;
  }
  return (
    <label className="field">
      <span>FSA account</span>
      <select value={selectedId ?? ''} onChange={(e) => onSelect(e.target.value)}>
        {accounts.map((a) => (
          <option key={a.account_id} value={a.account_id}>
            {a.account_number} {a.account_status === 'closed' ? '(closed)' : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
