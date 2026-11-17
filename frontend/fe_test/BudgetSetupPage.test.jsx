import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BudgetSetupPage from '../src/components/BudgetSetupPage';
import { ApiError } from '../src/api/dashboardApi';
import { ACCOUNTS, USER_ID } from './fixtures';
import { CREATED_DENTAL_2025, SETUP_2025, SETUP_2025_AFTER, SETUP_2026 } from './budgetFixtures';

const AS_OF = '2026-10-16';
const FROM_DASHBOARD = `?user_id=${USER_ID}&account_id=FSA001&year=2026`;

function makeApi(overrides = {}) {
  return {
    fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
    fetchBudgetSetup: vi.fn(({ year }) => Promise.resolve(year === 2025 ? SETUP_2025 : SETUP_2026)),
    createBudget: vi.fn(() => Promise.resolve(CREATED_DENTAL_2025)),
    updateBudget: vi.fn(({ amount, threshold }) => Promise.resolve({
      ...SETUP_2026.budgets[0], amount: Number(amount), alert_threshold: Number(threshold) })),
    ...overrides,
  };
}

function open(api, search = FROM_DASHBOARD) {
  return render(<BudgetSetupPage userId={USER_ID} asOf={AS_OF} search={search} api={api} />);
}

describe('Budget setup page (Screen 2)', () => {
  it('opens the account and plan year handed over by the dashboard link', async () => {
    const api = makeApi();
    open(api);
    const dental = await screen.findByTestId('setup-b-fsa001-dental');
    expect(api.fetchBudgetSetup).toHaveBeenLastCalledWith({
      userId: USER_ID, accountId: 'FSA001', year: 2026, asOf: AS_OF });
    expect(dental).toHaveTextContent('$300 of $400 · $100 left');
    expect(dental).toHaveTextContent('Alert at 75% ($300)');
    expect(dental).toHaveTextContent('Threshold reached');
    expect(screen.getByRole('heading', { name: /Budgets 2026/ })).toHaveTextContent('2026-01-01 to 2026-12-31');
  });

  it('says so when every category already has a budget this year', async () => {
    open(makeApi());
    expect(await screen.findByText(/every category already has a budget for 2026/i)).toBeInTheDocument();
  });

  it('opened from the sidebar (no account in the link), it uses the first account', async () => {
    const api = makeApi();
    open(api, `?user_id=${USER_ID}`);
    await screen.findByTestId('setup-b-fsa001-dental');
    expect(api.fetchBudgetSetup).toHaveBeenLastCalledWith({
      userId: USER_ID, accountId: 'FSA001', year: null, asOf: AS_OF });
  });

  it('creates a budget with the plan year dates and shows it after saving (FR-06)', async () => {
    const user = userEvent.setup();
    let saved = false;
    const api = makeApi({
      fetchBudgetSetup: vi.fn(() => Promise.resolve(saved ? SETUP_2025_AFTER : SETUP_2025)),
      createBudget: vi.fn(() => { saved = true; return Promise.resolve(CREATED_DENTAL_2025); }),
    });
    open(api, `?user_id=${USER_ID}&account_id=FSA001&year=2025`);
    const form = await screen.findByRole('region', { name: 'New budget' });
    expect(within(form).getByLabelText('Category')).toHaveValue('c-dental');
    await user.type(within(form).getByLabelText('Budget amount ($)'), '150');
    await user.clear(within(form).getByLabelText(/Alert threshold/));
    await user.type(within(form).getByLabelText(/Alert threshold/), '80');
    await user.click(within(form).getByRole('button', { name: 'Create budget' }));

    expect(api.createBudget).toHaveBeenCalledWith({
      userId: USER_ID, accountId: 'FSA001', year: 2025, categoryId: 'c-dental',
      amount: '150', threshold: '80', startDate: '2025-01-01', endDate: '2025-12-31', asOf: AS_OF });
    expect(await screen.findByText('Saved the Dental budget: $150, alert at 80%.')).toBeInTheDocument();
    // 2025 already holds $1,840 of Dental spending, so the new budget is exceeded at once
    const row = await screen.findByTestId('setup-budget-3f9c2a1b7e4d');
    expect(row).toHaveTextContent('$1,840 of $150 · $0 left');  // DASH-ADR-016
    expect(row).toHaveTextContent('Budget exceeded');
    // the form starts over for the next budget and cannot resend Dental
    const next = screen.getByRole('region', { name: 'New budget' });
    expect(within(next).getByRole('button', { name: 'Create budget' })).toBeEnabled();
    expect(within(next).getByLabelText('Budget amount ($)')).toHaveValue(null);
    expect(within(next).getByLabelText('Category')).toHaveValue('c-vision');
    expect(within(next).queryByRole('option', { name: 'Dental' })).not.toBeInTheDocument();
  });

  it('shows the backend rule when a create is rejected (422) and keeps the form', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const api = makeApi({
      createBudget: vi.fn(() => Promise.reject(new ApiError(422, 'budget amount must be greater than $0'))),
    });
    open(api, `?user_id=${USER_ID}&account_id=FSA001&year=2025`);
    const form = await screen.findByRole('region', { name: 'New budget' });
    await user.type(within(form).getByLabelText('Budget amount ($)'), '0');
    await user.click(within(form).getByRole('button', { name: 'Create budget' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('budget amount must be greater than $0');
    expect(within(form).getByRole('button', { name: 'Create budget' })).toBeEnabled();
    vi.restoreAllMocks();
  });

  it('edits only the amount and threshold of an existing budget (FR-07)', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    open(api);
    await user.click(await screen.findByRole('button', { name: 'Edit Dental budget' }));
    const form = screen.getByRole('region', { name: 'Edit Dental budget' });
    expect(within(form).queryByLabelText('Category')).not.toBeInTheDocument();
    expect(within(form).queryByLabelText('Start')).not.toBeInTheDocument();
    const amount = within(form).getByLabelText('Budget amount ($)');
    expect(amount).toHaveValue(400);
    await user.clear(amount);
    await user.type(amount, '500');
    await user.click(within(form).getByRole('button', { name: 'Save changes' }));
    expect(api.updateBudget).toHaveBeenCalledWith({
      userId: USER_ID, budgetId: 'b-fsa001-dental', amount: '500', threshold: '75' });
    expect(await screen.findByText('Updated the Dental budget: $500, alert at 75%.')).toBeInTheDocument();
    expect(api.fetchBudgetSetup).toHaveBeenCalledTimes(2);   // reloaded after saving
  });

  it('cancel leaves edit mode without saving', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    open(api);
    await user.click(await screen.findByRole('button', { name: 'Edit Dental budget' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('region', { name: 'Edit Dental budget' })).not.toBeInTheDocument();
    expect(api.updateBudget).not.toHaveBeenCalled();
  });

  it('switching the plan year loads that year', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    open(api);
    await screen.findByTestId('setup-b-fsa001-dental');
    await user.selectOptions(screen.getByLabelText('Plan year'), '2025');
    expect(await screen.findByText(/no category budgets for this plan year yet/i)).toBeInTheDocument();
    expect(api.fetchBudgetSetup).toHaveBeenLastCalledWith({
      userId: USER_ID, accountId: 'FSA001', year: 2025, asOf: AS_OF });
  });

  it("shows a friendly message for someone else's account (403) and can retry", async () => {
    const user = userEvent.setup();
    const fetchBudgetSetup = vi.fn()
      .mockRejectedValueOnce(new ApiError(403, 'user may not manage budgets for this account'))
      .mockResolvedValue(SETUP_2026);
    open(makeApi({ fetchBudgetSetup }));
    expect(await screen.findByText("You don't have access to this account.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('setup-b-fsa001-dental')).toBeInTheDocument();
  });

  it('links back to the dashboard keeping the test user and the account', async () => {
    open(makeApi(), `${FROM_DASHBOARD}&as_of=${AS_OF}`);
    await screen.findByTestId('setup-b-fsa001-dental');
    expect(screen.getByRole('link', { name: '← Back to dashboard' }))
      .toHaveAttribute('href', `/?user_id=${USER_ID}&as_of=${AS_OF}&account_id=FSA001`);
  });

  it("opened from a dashboard budget's Edit link, it opens that budget for editing (FR-07)", async () => {
    const api = makeApi();
    const user = userEvent.setup();
    open(api, `${FROM_DASHBOARD}&budget_id=b-fsa001-dental`);
    const form = await screen.findByRole('region', { name: 'Edit Dental budget' });
    const amount = within(form).getByLabelText('Budget amount ($)');
    await user.clear(amount);
    await user.type(amount, '450');
    await user.click(within(form).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.updateBudget).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER_ID, budgetId: 'b-fsa001-dental', amount: '450' })));
  });

  it('an unknown budget_id just opens the page for a new budget', async () => {
    open(makeApi(), `${FROM_DASHBOARD}&budget_id=b-nope`);
    await screen.findByTestId('setup-b-fsa001-dental');
    expect(screen.queryByRole('region', { name: /^Edit / })).not.toBeInTheDocument();
  });

  it('marks the page as active in the sidebar', async () => {
    open(makeApi());
    await waitFor(() => expect(screen.getByRole('link', { name: /Budget setup/ }))
      .toHaveAttribute('aria-current', 'page'));
  });
});
