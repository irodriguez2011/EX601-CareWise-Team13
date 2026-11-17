import { render, screen } from '@testing-library/react';
import App from '../src/App';
import { SETUP_2026 } from './budgetFixtures';

describe('App routing', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('/budget-setup opens the Budget setup page for the account and year handed over', async () => {
    const fetchMock = vi.fn((url) => Promise.resolve({ ok: true,
      json: () => Promise.resolve(url.includes('/api/accounts') ? [] : SETUP_2026) }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App location={{ pathname: '/budget-setup', search: '?user_id=u00122344&account_id=FSA001&year=2026&as_of=2026-10-16' }} />);
    expect(screen.getByRole('heading', { name: 'Budget setup' })).toBeInTheDocument();
    expect(await screen.findByTestId('setup-b-fsa001-dental')).toBeInTheDocument();
    const setupCall = fetchMock.mock.calls.map(([u]) => new URL(u)).find((u) => u.pathname === '/api/budget-setup');
    expect(Object.fromEntries(setupCall.searchParams)).toEqual({
      user_id: 'u00122344', account_id: 'FSA001', year: '2026', as_of: '2026-10-16' });
    expect(screen.getByRole('link', { name: '← Back to dashboard' }))
      .toHaveAttribute('href', '/?user_id=u00122344&as_of=2026-10-16&account_id=FSA001');
  });

  it('/budget-setup for a person with no FSA account says so', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve([]) })));
    render(<App location={{ pathname: '/budget-setup', search: '?user_id=u00847265' }} />);
    expect(await screen.findByText(/no linked fsa account/i)).toBeInTheDocument();
  });

  it('?user_id= picks the test person whose accounts are loaded', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App location={{ pathname: '/', search: '?user_id=u00847265' }} />);
    expect(await screen.findByText(/no linked fsa account/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toContain('/api/accounts?user_id=u00847265');
  });
});
