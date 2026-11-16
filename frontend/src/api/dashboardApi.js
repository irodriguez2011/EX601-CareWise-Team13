// Thin HTTP client for the dashboard endpoints in backend/carewise/presentation/api.py.
// The page never calculates balances or deadlines; the backend domain does (Checkpoint 1, Low Coupling).

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function buildUrl(path, params) {
  const url = new URL(path, API_BASE_URL);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });
  return url.toString();
}

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      if (body && body.detail) detail = body.detail;
    } catch {
      // body was not JSON; keep statusText
    }
    throw new ApiError(response.status, detail);
  }
  return response.json();
}

/** FR-01: the FSA accounts this user can select. */
export function fetchAccounts(userId) {
  return getJson(buildUrl('/api/accounts', { user_id: userId }));
}

/** FR-01..FR-04: balance, history (max 3 years), deadline notice and budgets. */
export function fetchDashboard({ userId, accountId, year, balanceType, asOf }) {
  return getJson(
    buildUrl('/api/dashboard', {
      user_id: userId,
      account_id: accountId,
      year,
      balance_type: balanceType,
      as_of: asOf,
    }),
  );
}
