import { ApiError } from '../src/api/dashboardApi';
import {
  addPlannedPurchase, changePlannedQuantity, fetchMyBudgets, fetchProductsPage, removePlannedPurchase,
} from '../src/api/productsApi';
import { getErrorLog } from '../src/utils/errorLog';

describe('productsApi', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('GETs the page for one budget', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: 1 }) }));
    vi.stubGlobal('fetch', fetchMock);
    await fetchProductsPage({ userId: 'u1', accountId: 'FSA001', budgetId: 'b-1' });
    expect(fetchMock.mock.calls[0][0])
      .toContain('/api/products/page?user_id=u1&account_id=FSA001&budget_id=b-1');
  });

  it('GETs the budget list for the picker, with the test date when given', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }));
    vi.stubGlobal('fetch', fetchMock);
    await fetchMyBudgets({ userId: 'u1', asOf: '2026-11-17' });
    await fetchMyBudgets({ userId: 'u1' });
    expect(fetchMock.mock.calls[0][0]).toContain('/api/products/budgets?user_id=u1&as_of=2026-11-17');
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/products\/budgets\?user_id=u1$/);
  });

  it('PUTs the new quantity of a planned product (FR-16)', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }));
    vi.stubGlobal('fetch', fetchMock);
    await changePlannedQuantity({ userId: 'u1', accountId: 'FSA001', budgetId: 'b-1', productId: 'p-1', quantity: 5 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/products\/planned-purchases\/p-1$/);
    expect(options.method).toBe('PUT');
    expect(JSON.parse(options.body)).toEqual({
      user_id: 'u1', account_id: 'FSA001', budget_id: 'b-1', quantity: 5,
    });
  });

  it('DELETEs a planned product, naming the budget in the query (FR-16)', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }));
    vi.stubGlobal('fetch', fetchMock);
    await removePlannedPurchase({ userId: 'u1', accountId: 'FSA001', budgetId: 'b-1', productId: 'p-1' });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toContain('/api/products/planned-purchases/p-1?user_id=u1&account_id=FSA001&budget_id=b-1');
    expect(options.method).toBe('DELETE');
  });

  it('sends the test-only as_of on every write when there is one', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }));
    vi.stubGlobal('fetch', fetchMock);
    const ids = { userId: 'u1', accountId: 'FSA001', budgetId: 'b-1', productId: 'p-1', asOf: '2027-01-05' };
    await addPlannedPurchase({ ...ids, quantity: 1 });
    await changePlannedQuantity({ ...ids, quantity: 2 });
    await removePlannedPurchase(ids);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).as_of).toBe('2027-01-05');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).as_of).toBe('2027-01-05');
    expect(fetchMock.mock.calls[2][0]).toContain('as_of=2027-01-05');
  });

  it('POSTs a planned purchase as JSON', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }));
    vi.stubGlobal('fetch', fetchMock);
    await addPlannedPurchase({ userId: 'u1', accountId: 'FSA001', budgetId: 'b-1', productId: 'p-1', quantity: 2 });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/products\/planned-purchases$/);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({
      user_id: 'u1', account_id: 'FSA001', budget_id: 'b-1', product_id: 'p-1', quantity: 2,
    });
  });

  it('turns an error reply into ApiError with the backend detail, and logs it', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: false, status: 400, statusText: 'Bad Request',
      json: () => Promise.resolve({ detail: 'Quantity must be at least 1.' }),
    })));
    const call = addPlannedPurchase({ userId: 'u1', accountId: 'A', budgetId: 'b', productId: 'p', quantity: 0 });
    await expect(call).rejects.toEqual(new ApiError(400, 'Quantity must be at least 1.'));
    expect(getErrorLog()[0]).toMatchObject({ status: 400, message: 'Quantity must be at least 1.' });
  });

  it('reports an unreachable backend as status 0', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(fetchProductsPage({ userId: 'u1', accountId: 'A', budgetId: 'b' }))
      .rejects.toMatchObject({ status: 0 });
  });
});
