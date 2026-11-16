import { render, screen } from '@testing-library/react';
import App from '../src/App';

describe('App routing', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('/budget-setup opens the Budget setup page with the account handed over', () => {
    render(<App location={{ pathname: '/budget-setup', search: '?user_id=u00563201&account_id=FSA007&year=2027' }} />);
    expect(screen.getByRole('heading', { name: 'Budget setup' })).toBeInTheDocument();
    expect(screen.getByTestId('handoff')).toHaveTextContent('account FSA007 · plan year 2027');
    expect(screen.getByRole('link', { name: '← Back to dashboard' })).toHaveAttribute('href', '/?user_id=u00563201');
  });

  it('/budget-setup without an account says so', () => {
    render(<App location={{ pathname: '/budget-setup', search: '' }} />);
    expect(screen.getByText(/no account was passed/i)).toBeInTheDocument();
  });

  it('?user_id= picks the test person whose accounts are loaded', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App location={{ pathname: '/', search: '?user_id=u00847265' }} />);
    expect(await screen.findByText(/no linked fsa account/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toContain('/api/accounts?user_id=u00847265');
  });
});
