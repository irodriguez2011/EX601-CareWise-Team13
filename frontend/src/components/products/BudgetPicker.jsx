// Budget picker: which of the user's budgets the Products page is planning for.
// Same look as the dashboard's account selector. When the user has budgets in more than
// one account, each option also names the account so two "Dental" budgets differ.
export default function BudgetPicker({ budgets, selectedId, onSelect }) {
  const manyAccounts = new Set(budgets.map((b) => b.account_id)).size > 1;
  const known = budgets.some((b) => b.budget_id === selectedId);
  return (
    <label className="account-select">
      Budget
      <select value={known ? selectedId : ''}
        onChange={(e) => onSelect(budgets.find((b) => b.budget_id === e.target.value))}>
        {!known && <option value="" disabled>Choose a budget</option>}
        {budgets.map((b) => (
          <option key={b.budget_id} value={b.budget_id}>
            {b.category_name} · {b.year}{manyAccounts ? ` · FSA ${b.account_number}` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
