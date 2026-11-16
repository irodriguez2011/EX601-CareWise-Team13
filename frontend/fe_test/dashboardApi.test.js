import { ApiError, fetchAccounts, fetchDashboard } from '../src/api/dashboardApi';
import { getErrorLog } from '../src/utils/errorLog';

function reply(status, body) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    statusText: 'status text',
    json: () => (body === undefined ? Promise.reject(new Error('no json')) : Promise.resolve(body)),
  });
}

describe('dashboardApi (FastAPI client)', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('calls /api/accounts with user_id', async () => {
    const fetchMock = vi.fn(() => reply(200, []));
    vi.stubGlobal('fetch', fetchMock);
    await fetchAccounts('u00122344');
    expect(fetchMock).toHaveBeenCalledWith('http://127.0.0.1:8000/api/accounts?user_id=u00122344');
  });

  it('builds the /api/dashboard query and leaves out empty params', async () => {
    const fetchMock = vi.fn(() => reply(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    await fetchDashboard({ userId: 'u1', accountId: 'FSA001', year: null, balanceType: 'spent', asOf: undefined });
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.pathname).toBe('/api/dashboard');
    expect(Object.fromEntries(url.searchParams)).toEqual({ user_id: 'u1', account_id: 'FSA001', balance_type: 'spent' });
  });

  it('passes year and as_of when given', async () => {
    const fetchMock = vi.fn(() => reply(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    await fetchDashboard({ userId: 'u1', accountId: 'FSA002', year: 2025, balanceType: 'remaining', asOf: '2027-01-15' });
    const params = new URL(fetchMock.mock.calls[0][0]).searchParams;
    expect(params.get('year')).toBe('2025');
    expect(params.get('as_of')).toBe('2027-01-15');
  });

  it('throws ApiError with the FastAPI detail on 403 and logs it', async () => {
    vi.stubGlobal('fetch', vi.fn(() => reply(403, { detail: 'user may not view this account' })));
    const err = await fetchDashboard({ userId: 'u1', accountId: 'FSA003' }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(403);
    expect(err.message).toBe('user may not view this account');
    expect(getErrorLog()).toEqual([expect.objectContaining({ status: 403, message: 'user may not view this account' })]);
  });

  it('logs a 404 and turns a 422 validation detail list into text', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockReturnValueOnce(reply(404, { detail: 'not found: FSA999' }))
      .mockReturnValueOnce(reply(422, { detail: [{ msg: 'Input should be a valid integer' }] })));
    await expect(fetchDashboard({ userId: 'u1', accountId: 'FSA999' })).rejects.toMatchObject({ status: 404 });
    await expect(fetchDashboard({ userId: 'u1', accountId: 'FSA001', year: 'abc' }))
      .rejects.toMatchObject({ status: 422, message: expect.stringContaining('valid integer') });
    expect(getErrorLog().map((e) => e.status)).toEqual([404, 422]);
  });

  it('uses statusText when the error body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(() => reply(500)));
    await expect(fetchAccounts('u1')).rejects.toMatchObject({ status: 500, message: 'status text' });
  });

  it('reports a network failure as status 0 and logs it', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(fetchAccounts('u1')).rejects.toMatchObject({ status: 0, message: 'Network error: backend unreachable' });
    expect(getErrorLog()[0]).toMatchObject({ status: 0, url: expect.stringContaining('/api/accounts') });
  });
});
