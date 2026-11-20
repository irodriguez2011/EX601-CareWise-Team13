import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dashboard from '../src/components/Dashboard';
import { ApiError } from '../src/api/dashboardApi';
import { ACCOUNTS, FSA001_2025, FSA001_2026, FSA002_GRACE, USER_ID, WITH_GRACE_BALANCE } from './fixtures';

function makeApi(overrides = {}) {
  return {
    fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
    fetchDashboard: vi.fn(({ accountId, year }) => {
      if (accountId === 'FSA002') return Promise.resolve(FSA002_GRACE);
      return Promise.resolve(year === 2025 ? FSA001_2025 : FSA001_2026);
    }),
    ...overrides,
  };
}

describe('Dashboard page (Screen 1)', () => {
  it('loads the first account and shows notice, bars, donut, budgets and years', async () => {
    const api = makeApi();
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('$1,171 will expire in 76 days on Dec 31, 2026.');
    expect(api.fetchAccounts).toHaveBeenCalledWith(USER_ID);
    expect(api.fetchDashboard).toHaveBeenLastCalledWith({
      userId: USER_ID, accountId: 'FSA001', year: null, balanceType: 'spent', asOf: '2026-10-16',
    });
    expect(screen.getByTestId('balance-spent')).toHaveTextContent('$829');
    expect(screen.getByTestId('donut-total')).toHaveTextContent('$829');
    expect(screen.getByText('⚠ Alert: 75% threshold reached')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Past years' })).toHaveTextContent('2026 current202520242023');
  });

  it('"Set up a budget" hands the user, account and shown plan year to the budget page', async () => {
    render(<Dashboard userId={USER_ID} search="?as_of=2026-10-16" api={makeApi()} />);
    await screen.findByRole('alert');
    expect(screen.getByRole('link', { name: '+ Set up a budget' })).toHaveAttribute(
      'href', '/budget-setup?as_of=2026-10-16&user_id=u00122344&account_id=FSA001&year=2026');
  });

  it("each budget's Edit link opens that budget on the budget page", async () => {
    render(<Dashboard userId={USER_ID} search="?as_of=2026-10-16" api={makeApi()} />);
    await screen.findByRole('alert');
    const [first] = FSA001_2026.budgets;
    expect(screen.getByRole('link', { name: `Edit ${first.category} budget` })).toHaveAttribute('href',
      `/budget-setup?as_of=2026-10-16&user_id=u00122344&account_id=FSA001&year=2026&budget_id=${first.budget_id}`);
  });

  it('opens the account named in ?account_id= (back from budget setup)', async () => {
    const api = makeApi();
    render(<Dashboard userId={USER_ID} search="?account_id=FSA002" api={api} />);
    await waitFor(() => expect(api.fetchDashboard).toHaveBeenCalled());
    expect(api.fetchDashboard.mock.calls[0][0].accountId).toBe('FSA002');
  });

  it("ignores an ?account_id= that is not one of the user's accounts", async () => {
    const api = makeApi();
    render(<Dashboard userId={USER_ID} search="?account_id=FSA999" api={api} />);
    await waitFor(() => expect(api.fetchDashboard).toHaveBeenCalled());
    expect(api.fetchDashboard.mock.calls.every(([a]) => a.accountId === 'FSA001')).toBe(true);
  });

  it('places the deadline notice above the balance and panels', async () => {
    render(<Dashboard userId={USER_ID} api={makeApi()} />);
    const notice = await screen.findByRole('alert');
    const balance = screen.getByRole('region', { name: 'FSA balance' });
    // eslint-disable-next-line no-bitwise
    expect(notice.compareDocumentPosition(balance) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('switching to the Remaining tab refetches with balance_type=remaining', async () => {
    const api = makeApi();
    render(<Dashboard userId={USER_ID} api={api} />);
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('tab', { name: 'Remaining' }));
    await waitFor(() => expect(api.fetchDashboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ balanceType: 'remaining' })));
  });

  it('clicking the Spent bar at the top switches the donut back to Spent', async () => {
    const api = makeApi();
    render(<Dashboard userId={USER_ID} api={api} />);
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('tab', { name: 'Remaining' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Remaining' })).toHaveAttribute('aria-selected', 'true'));
    await userEvent.click(screen.getByRole('button', { name: /show spent by category/i }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Spent' })).toHaveAttribute('aria-selected', 'true'));
    expect(api.fetchDashboard).toHaveBeenLastCalledWith(expect.objectContaining({ balanceType: 'spent' }));
    expect(screen.getByRole('button', { name: /show spent by category/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('"Eligible Products" shows on the Remaining view of the current year only', async () => {
    const pastWithBudgets = { ...FSA001_2025, budgets: FSA001_2026.budgets.map((b) => ({ ...b, budget_id: `${b.budget_id}-2025` })) };
    const api = makeApi({
      fetchDashboard: vi.fn(({ year }) => Promise.resolve(year === 2025 ? pastWithBudgets : FSA001_2026)),
    });
    render(<Dashboard userId={USER_ID} search="?as_of=2026-10-16" api={api} />);
    await screen.findByRole('alert');
    expect(screen.queryByRole('link', { name: /Eligible Products/ })).not.toBeInTheDocument();  // Spent view

    await userEvent.click(screen.getByRole('tab', { name: 'Remaining' }));
    const dental = await screen.findByRole('link', { name: 'Eligible Products for Dental' });
    expect(dental).toHaveAttribute('href',
      `/products?as_of=2026-10-16&user_id=${USER_ID}&account_id=FSA001&budget_id=b-fsa001-dental`);
    const withLeft = FSA001_2026.budgets.filter((b) => b.remaining > 0).length;
    expect(screen.getAllByRole('link', { name: /Eligible Products/ })).toHaveLength(withLeft);

    await userEvent.click(screen.getByRole('button', { name: '2025' }));                     // past year
    await waitFor(() => expect(screen.getByTestId('balance-spent')).toHaveTextContent('$1,840'));
    expect(screen.getByRole('tab', { name: 'Remaining' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('link', { name: /Eligible Products/ })).not.toBeInTheDocument();
  });

  it('greets the user by first name below the subtitle', async () => {
    const api = makeApi({ fetchDashboard: vi.fn(() => Promise.resolve(
      { ...FSA001_2026, user: { user_id: USER_ID, name: 'Maria Santos' } })) });
    render(<Dashboard userId={USER_ID} api={api} />);
    const welcome = await screen.findByTestId('welcome');
    expect(welcome).toHaveTextContent(/^Welcome back, Maria!$/);
    const subtitle = screen.getByText('FSA balance and category budgets');
    // eslint-disable-next-line no-bitwise
    expect(subtitle.compareDocumentPosition(welcome) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows no greeting when the API sends no user', async () => {
    render(<Dashboard userId={USER_ID} api={makeApi()} />);
    await screen.findByRole('alert');
    expect(screen.queryByTestId('welcome')).not.toBeInTheDocument();
  });

  it('the budget panel Spent | Remaining switch and the donut tabs stay in sync', async () => {
    const api = makeApi();
    render(<Dashboard userId={USER_ID} api={api} />);
    await screen.findByRole('alert');
    const panel = within(screen.getByRole('group', { name: 'Budget view' }));
    expect(panel.getByRole('button', { name: 'Spent' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(panel.getByRole('button', { name: 'Remaining' }));          // panel -> donut
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Remaining' })).toHaveAttribute('aria-selected', 'true'));
    expect(api.fetchDashboard).toHaveBeenLastCalledWith(expect.objectContaining({ balanceType: 'remaining' }));
    expect(panel.getByRole('button', { name: 'Remaining' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('tab', { name: 'Spent' }));                // donut -> panel
    await waitFor(() => expect(panel.getByRole('button', { name: 'Spent' })).toHaveAttribute('aria-pressed', 'true'));
    expect(panel.getByRole('button', { name: 'Remaining' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('clicking a past year loads that year and keeps the year row', async () => {
    const api = makeApi();
    render(<Dashboard userId={USER_ID} api={api} />);
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('button', { name: '2025' }));
    await waitFor(() => expect(screen.getByTestId('balance-spent')).toHaveTextContent('$1,840'));
    expect(api.fetchDashboard).toHaveBeenLastCalledWith(expect.objectContaining({ year: 2025 }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); // no notice for a closed year
    expect(screen.getByRole('button', { name: '2025' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^2026\s*current$/ })).toBeInTheDocument();
  });

  it('switching account resets the year and shows that account (grace deadline)', async () => {
    const api = makeApi();
    render(<Dashboard userId={USER_ID} api={api} />);
    await screen.findByRole('alert');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Account' }), 'FSA002');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('on Mar 31, 2027 after 75 days grace period ends.'));
    expect(api.fetchDashboard).toHaveBeenLastCalledWith(expect.objectContaining({ accountId: 'FSA002', year: null }));
  });

  it('grace-period money shows only in the deadline notice, not as a balance line', async () => {
    const api = makeApi({ fetchDashboard: vi.fn(() => Promise.resolve(WITH_GRACE_BALANCE)) });
    render(<Dashboard userId={USER_ID} api={api} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '$1,500 will expire on Mar 31, 2027 after 75 days grace period ends.');
    expect(screen.getByRole('region', { name: 'FSA balance' })).not.toHaveTextContent(/grace period/);
  });

  it.each([
    [403, 'user may not view this account', /don't have access/i],
    [404, 'not found: FSA001', /not found/i],
    [0, 'Network error: backend unreachable', /can't reach the carewise server/i],
  ])('shows a friendly message for %s and Retry refetches', async (status, detail, expected) => {
    const fetchDashboard = vi.fn()
      .mockRejectedValueOnce(new ApiError(status, detail))
      .mockResolvedValue(FSA001_2026);
    render(<Dashboard userId={USER_ID} api={makeApi({ fetchDashboard })} />);
    expect(await screen.findByText(expected)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('$1,171');
  });

  it('with no active plan year: hides the panels but keeps the history years', async () => {
    const noCurrent = {
      ...FSA001_2026, plan_year: null, balance: null, balance_type: null,
      deadline_notice: null, budgets: [],
      history: [{ year: 2026, total: 2000, spent: 829, remaining: 1171 }, ...FSA001_2026.history.slice(0, 2)],
    };
    const api = makeApi({ fetchDashboard: vi.fn(() => Promise.resolve(noCurrent)) });
    render(<Dashboard userId={USER_ID} api={api} />);
    expect(await screen.findByText(/no plan year is active/i)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Category budgets' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Past years' })).toHaveTextContent('202620252024');
    await userEvent.click(screen.getByRole('button', { name: '2025' }));
    expect(api.fetchDashboard).toHaveBeenLastCalledWith(expect.objectContaining({ year: 2025 }));
  });

  it('shows a message when the user has no linked account', async () => {
    const api = makeApi({ fetchAccounts: vi.fn(() => Promise.resolve([])) });
    render(<Dashboard userId="u00789120" api={api} />);
    expect(await screen.findByText(/no linked fsa account/i)).toBeInTheDocument();
    expect(api.fetchDashboard).not.toHaveBeenCalled();
  });

  it('shows the over-limit notice right below the deadline notice (gap G1, DASH-ADR-016)', async () => {
    const over = 'You have spent over $0.01 of the 2026 allowable FSA total. Please check your account.';
    const api = makeApi({ fetchDashboard: vi.fn(() => Promise.resolve({ ...FSA001_2026, over_limit_notices: [over] })) });
    render(<Dashboard userId={USER_ID} api={api} />);
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
    const [deadline, overLimit] = screen.getAllByRole('alert');
    expect(deadline).toHaveTextContent('$1,171 will expire in 76 days on Dec 31, 2026.');
    expect(overLimit).toHaveTextContent(over);
    expect(deadline.compareDocumentPosition(overLimit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(overLimit.compareDocumentPosition(screen.getByTestId('balance-spent'))
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
