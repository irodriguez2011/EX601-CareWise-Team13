// Thin HTTP client for the Products page endpoints in backend/carewise/products/api.py.
// Every number (spent, planned, left after plan, how many fit) comes from the backend;
// money arrives as exact text such as "42.03" (ADR-0003).
import { API_BASE_URL, ApiError, buildUrl } from './dashboardApi';
import { logError } from '../utils/errorLog';

async function requestJson(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    const message = 'Network error: backend unreachable';
    logError({ url, status: 0, message });
    throw new ApiError(0, message);
  }
  if (!response.ok) {
    let detail = response.statusText || `HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (body && body.detail) {
        detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // body was not JSON; keep statusText
    }
    logError({ url, status: response.status, message: detail });
    throw new ApiError(response.status, detail);
  }
  return response.json();
}

/** Budget picker: the budgets of the current plan year in the user's own accounts. */
export function fetchMyBudgets({ userId, asOf }) {
  return requestJson(buildUrl('/api/products/budgets', { user_id: userId, as_of: asOf }));
}

/** FR-11, FR-15: the page for one budget (products of its category, plan, totals). */
export function fetchProductsPage({ userId, accountId, budgetId }) {
  return requestJson(buildUrl('/api/products/page', {
    user_id: userId, account_id: accountId, budget_id: budgetId,
  }));
}

/** FR-14: add a product with a quantity; returns the updated page plus a message. */
export function addPlannedPurchase({ userId, accountId, budgetId, productId, quantity, asOf }) {
  return requestJson(new URL('/api/products/planned-purchases', API_BASE_URL).toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_id: userId, account_id: accountId, budget_id: budgetId,
      product_id: productId, quantity, ...(asOf ? { as_of: asOf } : {}),
    }),
  });
}

/** FR-16: set a planned product's quantity (replaces it, does not add to it). */
export function changePlannedQuantity({ userId, accountId, budgetId, productId, quantity, asOf }) {
  const path = `/api/products/planned-purchases/${encodeURIComponent(productId)}`;
  return requestJson(new URL(path, API_BASE_URL).toString(), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_id: userId, account_id: accountId, budget_id: budgetId, quantity,
      ...(asOf ? { as_of: asOf } : {}),
    }),
  });
}

/** FR-16: remove a product from the plan. */
export function removePlannedPurchase({ userId, accountId, budgetId, productId, asOf }) {
  const path = `/api/products/planned-purchases/${encodeURIComponent(productId)}`;
  return requestJson(buildUrl(path, {
    user_id: userId, account_id: accountId, budget_id: budgetId, as_of: asOf,
  }), { method: 'DELETE' });
}
