import { createBudget, detailText, fetchBudgetSetup, updateBudget } from '../src/api/budgetApi';
import { ApiError } from '../src/api/dashboardApi';
import { getErrorLog } from '../src/utils/errorLog';

function reply(status, body) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    statusText: 'status text',
    json: () => (body === undefined ? Promise.reject(new Error('no json')) : Promise.resolve(body)),
  });
}

describe('budgetApi (FastAPI client for the budget setup page)', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('GET /api/budget-setup carries user, account, year and as_of; leaves out empty ones', async () => {
    const fetchMock = vi.fn(() => reply(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    await fetchBudgetSetup({ userId: 'u1', accountId: 'FSA001', year: null, asOf: undefined });
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.pathname).toBe('/api/budget-setup');
    expect(Object.fromEntries(url.searchParams)).toEqual({ user_id: 'u1', account_id: 'FSA001' });
  });

  it('POST /api/budgets sends money and percent as text', async () => {
    const fetchMock = vi.fn(() => reply(201, {}));
    vi.stubGlobal('fetch', fetchMock);
    await createBudget({ userId: 'u1', accountId: 'FSA001', year: 2025, categoryId: 'c-dental',
      amount: '150.50', threshold: '80', startDate: '2025-01-01', endDate: '2025-12-31', asOf: '2026-10-16' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe('/api/budgets');
    expect(new URL(url).searchParams.get('as_of')).toBe('2026-10-16');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ user_id: 'u1', account_id: 'FSA001', year: 2025,
      category_id: 'c-dental', budget_amount: '150.50', alert_threshold: '80',
      start_date: '2025-01-01', end_date: '2025-12-31' });
  });

  it('PUT /api/budgets/{id} sends only the amount and threshold', async () => {
    const fetchMock = vi.fn(() => reply(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    await updateBudget({ userId: 'u1', budgetId: 'b-fsa001-dental', amount: 500, threshold: 75 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe('/api/budgets/b-fsa001-dental');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ user_id: 'u1', budget_amount: '500', alert_threshold: '75' });
  });

  it('turns a FastAPI field-error list into readable text and logs it', async () => {
    vi.stubGlobal('fetch', vi.fn(() => reply(422, { detail: [
      { loc: ['body', 'budget_amount'], msg: 'Decimal input should have no more than 2 decimal places' }] })));
    const err = await createBudget({ userId: 'u1', accountId: 'FSA001', categoryId: 'c-dental',
      amount: '10.001', threshold: '80' }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(422);
    expect(err.message).toBe('budget amount: Decimal input should have no more than 2 decimal places');
    expect(getErrorLog()).toEqual([expect.objectContaining({ status: 422 })]);
  });

  it('keeps a plain string detail as it is', () => {
    expect(detailText('alert threshold must be above 0% and at most 100%'))
      .toBe('alert threshold must be above 0% and at most 100%');
  });

  it('reports a network failure as status 0', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    const err = await updateBudget({ userId: 'u1', budgetId: 'b1', amount: 1, threshold: 1 }).catch((e) => e);
    expect(err.status).toBe(0);
  });
});
