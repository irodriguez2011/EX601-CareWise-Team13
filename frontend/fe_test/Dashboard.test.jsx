import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dashboard from '../src/components/Dashboard';
import { ApiError } from '../src/api/dashboardApi';
import { ACCOUNTS, FSA001_2025, FSA001_2026, FSA002_GRACE, USER_ID, WITH_GRACE_BALANCE } from './fixtures';

// These tests read the Graph view (the number beside the chart); the dashboard opens on
// By category unless Graph was picked before, so start each test with Graph picked.
beforeEach(() => { window.localStorage.setItem('carewise-spending-chart', JSON.stringify('graph')); });

// The generated gradient draws on a canvas (WebGL), which jsdom doesn't have: a stand-in
// shows which props the Deadline panel gives it.
vi.mock('../src/components/backgrounds/darkDeadlineGradient.js', () => ({
  default: ({ paused }) => <div data-testid="rail-gradient" data-paused={String(paused)} />,
}));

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
  it('loads the first account and shows notice, balance, chart, budgets and years', async () => {
    const api = makeApi();
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('$1,171 will expire in 76 days on Dec 31, 2026.');
    expect(api.fetchAccounts).toHaveBeenCalledWith(USER_ID);
    expect(api.fetchDashboard).toHaveBeenLastCalledWith({
      userId: USER_ID, accountId: 'FSA001', year: null, balanceType: 'spent', asOf: '2026-10-16',
    });
    expect(screen.getByTestId('balance-spent')).toHaveTextContent('$829');
    expect(screen.getByTestId('balance-caption')).toHaveTextContent('of $2,000 for 2026');
    expect(screen.getByRole('img', { name: 'Spending by month in 2026' })).toBeInTheDocument();
    expect(screen.getByTestId('today-marker')).toBeInTheDocument();
    expect(screen.getByText('⚠ Alert: 75% threshold reached')).toBeInTheDocument();
    const years = within(screen.getByRole('combobox', { name: 'Plan year' }));
    expect(years.getAllByRole('option').map((o) => o.textContent))
      .toEqual(['2026 (current)', '2025', '2024', '2023']);
  });

  it('shows one chart at a time: the donut replaces the number and the graph', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={makeApi()} />);
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('tab', { name: 'By category' }));
    expect(screen.getByTestId('donut-total')).toHaveTextContent('$829');
    expect(screen.queryByTestId('balance-spent')).not.toBeInTheDocument();   // no second price
    expect(screen.queryByRole('img', { name: /by month/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Graph' }));
    expect(screen.queryByTestId('donut-total')).not.toBeInTheDocument();
    expect(screen.getByTestId('balance-spent')).toHaveTextContent('$829');
  });

  it('a past plan year is drawn in full, without the Today line', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={makeApi()} />);
    await screen.findByRole('alert');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Plan year' }), '2025');
    await waitFor(() => expect(screen.getByTestId('balance-spent')).toHaveTextContent('$1,840'));
    expect(screen.queryByTestId('today-marker')).not.toBeInTheDocument();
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

  it('the number beside the graph follows the Spent | Remaining tabs', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={makeApi()} />);
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('tab', { name: 'Remaining' }));
    await waitFor(() => expect(screen.getByTestId('balance-remaining')).toHaveTextContent('$1,171'));
    expect(screen.getByTestId('balance-caption')).toHaveTextContent('left of $2,000 for 2026');
    expect(screen.getByRole('img', { name: 'Money left by month in 2026' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Spent' }));
    await waitFor(() => expect(screen.getByTestId('balance-spent')).toHaveTextContent('$829'));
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

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Plan year' }), '2025');                     // past year
    await waitFor(() => expect(screen.getByTestId('balance-remaining')).toHaveTextContent('$160'));
    expect(screen.getByRole('tab', { name: 'Remaining' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('link', { name: /Eligible Products/ })).not.toBeInTheDocument();
  });

  it('the page title greets the user by first name', async () => {
    const api = makeApi({ fetchDashboard: vi.fn(() => Promise.resolve(
      { ...FSA001_2026, user: { user_id: USER_ID, name: 'Maria Santos' } })) });
    render(<Dashboard userId={USER_ID} api={api} />);
    const welcome = await screen.findByTestId('welcome');
    expect(welcome).toHaveTextContent(/^Welcome back, Maria!$/);
    expect(screen.getByRole('heading', { level: 1 })).toBe(welcome);
    expect(screen.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument();
  });

  it('says just "Welcome back!" when the API sends no user', async () => {
    render(<Dashboard userId={USER_ID} api={makeApi()} />);
    await screen.findByRole('alert');
    expect(screen.queryByTestId('welcome')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Welcome back!$/);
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
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Plan year' }), '2025');
    await waitFor(() => expect(screen.getByTestId('balance-spent')).toHaveTextContent('$1,840'));
    expect(api.fetchDashboard).toHaveBeenLastCalledWith(expect.objectContaining({ year: 2025 }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); // no notice for a closed year
    expect(screen.getByRole('combobox', { name: 'Plan year' })).toHaveValue('2025');
    expect(screen.getByRole('option', { name: '2026 (current)' })).toBeInTheDocument();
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
    expect(within(screen.getByRole('combobox', { name: 'Plan year' })).getAllByRole('option')
      .map((o) => o.textContent)).toEqual(['Choose a year', '2026', '2025', '2024']);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Plan year' }), '2025');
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

describe('Dashboard header buttons, alerts and Deadline panel', () => {
  function api(dashboard = FSA001_2026) {
    return {
      fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
      fetchDashboard: vi.fn(({ year }) => Promise.resolve(year === 2025
        ? { ...FSA001_2025, plan_dates: { start: '2025-01-01', end: '2025-12-31' } }
        : { ...dashboard, plan_dates: { start: '2026-01-01', end: '2026-12-31' } })),
    };
  }

  it('shows the plan dates, Edit budgets and New budget for the current year', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" search="?as_of=2026-10-16" api={api()} />);
    expect(await screen.findByTestId('plan-dates')).toHaveTextContent('Jan 1 – Dec 31, 2026');
    const href = '/budget-setup?as_of=2026-10-16&user_id=u00122344&account_id=FSA001&year=2026';
    expect(screen.getByRole('link', { name: 'Edit budgets' })).toHaveAttribute('href', href);
    expect(screen.getByRole('link', { name: 'New budget' })).toHaveAttribute('href', href);
  });

  it('a past year offers View budgets only', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api()} />);
    await screen.findByTestId('plan-dates');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Plan year' }), '2025');
    expect(await screen.findByRole('link', { name: 'View budgets' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New budget' })).not.toBeInTheDocument();
    expect(screen.getByTestId('days-left')).toHaveTextContent('2025 ended');
  });

  it('the bell lists the alerts from the API flags', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api()} />);
    await screen.findByTestId('plan-dates');
    const bell = screen.getByRole('button', { name: 'Alerts: 1' });
    await userEvent.click(bell);
    const panel = screen.getByRole('dialog', { name: 'Alerts' });
    expect(panel).toHaveTextContent('Dental hit its 75% alert');
    expect(panel).toHaveTextContent('$300 of $400 spent');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Alerts' })).not.toBeInTheDocument();
  });

  it('settings switches the app to dark mode and remembers it', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api()} />);
    await screen.findByTestId('plan-dates');
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('tab', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('carewise-theme')).toBe('dark');
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('tab', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    window.localStorage.removeItem('carewise-theme');
  });

  it('the Deadline panel counts the days left and suggests budgets with money left', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" search="?as_of=2026-10-16" api={api()} />);
    const rail = within(await screen.findByRole('complementary', { name: 'Deadline' }));
    expect(rail.getByTestId('days-left')).toHaveTextContent('76 days left');
    expect(rail.getByText(/Your plan year ends Dec 31, 2026/)).toHaveTextContent('$1,171 expires');
    const steps = rail.getAllByRole('link');
    expect(steps.map((a) => a.textContent)).toEqual([
      'Plan mental health purchases$220 left in Mental health',
      'Plan prescriptions purchases$180 left in Prescriptions',
      'Plan dental purchases$100 left in Dental',
    ]);
    expect(steps[2]).toHaveAttribute('href',
      '/products?as_of=2026-10-16&user_id=u00122344&account_id=FSA001&budget_id=b-fsa001-dental');
  });
});

describe('Deadline panel: close, reopen, resize, dark-mode background', () => {
  function api() {
    return {
      fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
      fetchDashboard: vi.fn(() => Promise.resolve({ ...FSA001_2026, plan_dates: { start: '2026-01-01', end: '2026-12-31' } })),
    };
  }
  const rail = () => screen.queryByRole('complementary', { name: 'Deadline' });

  it('× closes the panel, the deadline button brings it back, and closed is remembered', async () => {
    const { unmount } = render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api()} />);
    await screen.findByTestId('days-left');
    const toggle = screen.getByRole('button', { name: 'Deadline panel' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Close deadline panel' }));
    expect(rail()).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveFocus();
    unmount();

    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api()} />);   // next visit
    await screen.findByTestId('plan-dates');
    expect(rail()).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Deadline panel' }));
    expect(rail()).toBeInTheDocument();
  });

  it('the left edge resizes the panel with the keyboard, between 280 and 520 px', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api()} />);
    await screen.findByTestId('days-left');
    const edge = screen.getByRole('separator', { name: 'Resize deadline panel' });
    expect(edge).toHaveAttribute('aria-valuenow', '320');
    edge.focus();
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(edge).toHaveAttribute('aria-valuenow', '352');
    expect(rail().style.getPropertyValue('--rail-width')).toBe('352px');
    await userEvent.keyboard('{Home}');
    expect(edge).toHaveAttribute('aria-valuenow', '520');
    await userEvent.keyboard('{End}{ArrowRight}');
    expect(edge).toHaveAttribute('aria-valuenow', '280');
    expect(window.localStorage.getItem('carewise-deadline-width')).toBe('280');
  });

  it('shows the animated gradient only in dark mode; Settings has only Appearance', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api()} />);
    await screen.findByTestId('days-left');
    expect(screen.queryByTestId('rail-background')).not.toBeInTheDocument();      // light
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const settings = within(screen.getByRole('dialog', { name: 'Settings' }));
    await userEvent.click(settings.getByRole('tab', { name: 'Dark' }));
    expect(await screen.findByTestId('rail-gradient')).toBeInTheDocument();
    expect(screen.getByTestId('rail-background')).toHaveAttribute('aria-hidden', 'true');   // decorative
    expect(settings.queryByRole('tab', { name: 'Off' })).not.toBeInTheDocument();   // no motion switch
    await userEvent.click(settings.getByRole('tab', { name: 'Light' }));
    expect(screen.queryByTestId('rail-background')).not.toBeInTheDocument();
  });
});

describe('the deadline banner and the Deadline panel', () => {
  const withDates = { ...FSA001_2026, plan_dates: { start: '2026-01-01', end: '2026-12-31' } };
  const api = (d = withDates) => ({
    fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
    fetchDashboard: vi.fn(() => Promise.resolve(d)),
  });

  it('marks the banner to step aside while the panel is open, and back when it closes', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api()} />);
    await screen.findByTestId('days-left');
    expect(screen.getByTestId('deadline-slot')).toHaveAttribute('data-rail-open', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('$1,171 will expire');   // still there for small screens
    await userEvent.click(screen.getByRole('button', { name: 'Close deadline panel' }));
    expect(screen.getByTestId('deadline-slot')).toHaveAttribute('data-rail-open', 'false');
  });

  it('a grace-period notice always shows (the panel is about the newer year)', async () => {
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api({ ...WITH_GRACE_BALANCE, plan_dates: withDates.plan_dates })} />);
    await screen.findByRole('alert');
    expect(screen.getByTestId('deadline-slot')).toHaveAttribute('data-rail-open', 'false');
  });

  it('the gradient sits in the countdown card, not behind the whole panel', async () => {
    window.localStorage.setItem('carewise-theme', 'dark');            // saved choice: Dark
    render(<Dashboard userId={USER_ID} asOf="2026-10-16" api={api()} />);
    const background = await screen.findByTestId('rail-background');
    expect(background.parentElement).toHaveClass('rail__hero');
  });
});
