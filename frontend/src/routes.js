// Page addresses shared by every page. The dashboard links into the Budget setup page
// (budget slice) and that page links back to the same account.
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
 * plus the plan year the dashboard is showing. With budgetId the page opens that budget
 * for editing (FR-07).
 */
export function budgetSetupHref({ userId, accountId, year, budgetId }, currentSearch = '') {
  return buildHref(ROUTES.budgetSetup,
    { user_id: userId, account_id: accountId, year, budget_id: budgetId }, currentSearch);
}

/**
 * Dashboard -> Products: "Eligible Products" on a budget with money left opens the Products
 * page for that budget (the page reads ?account_id=&budget_id=).
 */
export function productsHref({ userId, accountId, budgetId }, currentSearch = '') {
  return buildHref(ROUTES.products,
    { user_id: userId, account_id: accountId, budget_id: budgetId }, currentSearch);
}

/** Keeps the page's current choice (account, budget) in the address bar without a reload,
 * so refreshing or sharing the link reopens the same account. */
export function replaceUrl(href) {
  if (typeof window !== 'undefined' && window.history?.replaceState) {
    window.history.replaceState(null, '', href);
  }
}

/** Budget setup -> Dashboard: back to the same account. */
export function dashboardHref({ accountId }, currentSearch = '') {
  return buildHref(ROUTES.dashboard, { account_id: accountId }, currentSearch);
}
