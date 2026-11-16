// FR-01: "As a user, I can select ... my linked FSA account". Top-right in the wireframe.
// The provider name ("Aetna" in the wireframe) is not in the API or database, so it is left out.
export default function AccountSelector({ accounts, selectedId, onSelect }) {
  if (!accounts.length) {
    return <p className="empty">No linked FSA account found.</p>;
  }
  return (
    <label className="account-select">
      <span>Account</span>
      <select value={selectedId ?? ''} onChange={(e) => onSelect(e.target.value)}>
        {accounts.map((a) => (
          <option key={a.account_id} value={a.account_id}>
            FSA · {a.account_number}{a.account_status === 'closed' ? ' (closed)' : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
