// HTTP client for the Budget setup page (budget slice). Same error handling and
// error log as dashboardApi.js (DASH-ADR-015); the backend owns every budget rule.
import { logError } from '../utils/errorLog';
import { ApiError, buildUrl } from './dashboardApi';

async function requestJson(url, init) {
  let response;
  try {
    response = await fetch(url, init);
  } catch {
    const message = 'Network error: backend unreachable';
    logError({ url, status: 0, message });
    throw new ApiError(0, message);
  }
  if (!response.ok) {
    let detail = response.statusText || `HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (body && body.detail) detail = detailText(body.detail);
    } catch {
      // body was not JSON; keep statusText
    }
    logError({ url, status: response.status, message: detail });
    throw new ApiError(response.status, detail);
  }
  return response.json();
}

/** FastAPI sends a list of field errors for bad input; show their messages. */
export function detailText(detail) {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail.map((e) => {
      const field = Array.isArray(e.loc) ? e.loc[e.loc.length - 1] : null;
      return field ? `${String(field).replace(/_/g, ' ')}: ${e.msg}` : e.msg;
    }).join('; ');
  }
  return JSON.stringify(detail);
}

function sendJson(method, url, body) {
  return requestJson(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** Opens the page: account, plan year, categories and this year's budgets. */
export function fetchBudgetSetup({ userId, accountId, year, asOf }) {
  return requestJson(buildUrl('/api/budget-setup', {
    user_id: userId, account_id: accountId, year, as_of: asOf,
  }));
}

/** FR-06. Money and percent go as text so they never become floats on the way. */
export function createBudget({ userId, accountId, year, categoryId, amount, threshold,
  startDate, endDate, asOf }) {
  return sendJson('POST', buildUrl('/api/budgets', { as_of: asOf }), {
    user_id: userId,
    account_id: accountId,
    year,
    category_id: categoryId,
    budget_amount: String(amount),
    alert_threshold: String(threshold),
    start_date: startDate || null,
    end_date: endDate || null,
  });
}

/** FR-07: only the amount and the alert threshold can change (not in a history year). */
export function updateBudget({ userId, budgetId, amount, threshold, asOf }) {
  return sendJson('PUT', buildUrl(`/api/budgets/${encodeURIComponent(budgetId)}`, { as_of: asOf }), {
    user_id: userId,
    budget_amount: String(amount),
    alert_threshold: String(threshold),
  });
}

/** Removes a budget the user no longer wants (not in a history year). */
export function deleteBudget({ userId, budgetId, asOf }) {
  return requestJson(buildUrl(`/api/budgets/${encodeURIComponent(budgetId)}`, {
    user_id: userId, as_of: asOf,
  }), { method: 'DELETE' });
}
