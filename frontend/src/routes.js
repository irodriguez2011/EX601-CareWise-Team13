// Page addresses shared by every page. When the Budget setup page (Nathan's slice) is built,
// it plugs in at ROUTES.budgetSetup; the dashboard links already point there.
export const ROUTES = {
  dashboard: '/',
  budgetSetup: '/budget-setup',
  products: '/products',
};

// Test-only query parameters carried from page to page: who is "logged in" (until login
// exists) and the date the backend treats as today.
const CARRIED = ['user_id', 'as_of'];

export function buildHref(path, params = {}, currentSearch = '') {
  const current = new URLSearchParams(currentSearch);
  const query = new URLSearchParams();
  CARRIED.forEach((key) => { if (current.get(key)) query.set(key, current.get(key)); });
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  });
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}

/**
 * Dashboard -> Budget setup handoff. Checkpoint 1 starts that page with
 * BudgetController.show_setup_options(user_id, account_id), so the link carries both,
 * plus the plan year the dashboard is showing.
 */
export function budgetSetupHref({ userId, accountId, year }, currentSearch = '') {
  return buildHref(ROUTES.budgetSetup, { user_id: userId, account_id: accountId, year }, currentSearch);
}
