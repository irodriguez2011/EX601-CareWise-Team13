// Budget setup: removing a budget, and history (ended) plan years being read-only.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteBudget } from '../src/api/budgetApi';
import { ApiError } from '../src/api/dashboardApi';
import BudgetSetupPage from '../src/components/BudgetSetupPage';
import Dashboard from '../src/components/Dashboard';
import { clearErrorLog } from '../src/utils/errorLog';
import { ACCOUNTS, FSA001_2025, FSA001_2026, USER_ID } from './fixtures';
import { SETUP_2026 } from './budgetFixtures';

// These tests read the Graph view (the number beside the chart); the dashboard opens on
// By category unless Graph was picked before, so start each test with Graph picked.
beforeEach(() => { window.localStorage.setItem('carewise-spending-chart', JSON.stringify('graph')); });

const AS_OF = '2026-10-16';
const OPEN_2026 = { ...SETUP_2026, plan_year: { ...SETUP_2026.plan_year, editable: true } };
const HISTORY_2025 = {
  ...SETUP_2026,
  plan_year: { plan_year_id: 'FSA001-2025', year: 2025, start_date: '2025-01-01', end_date: '2025-12-31', editable: false },
  budgets: SETUP_2026.budgets.map((b) => ({ ...b, budget_id: `${b.budget_id}-2025` })),
};
const WITHOUT_DENTAL = { ...OPEN_2026, budgets: OPEN_2026.budgets.filter((b) => b.budget_id !== 'b-fsa001-dental') };

function makeApi(overrides = {}) {
  let removed = false;
  return {
    fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
    fetchBudgetSetup: vi.fn(({ year }) => Promise.resolve(
      year === 2025 ? HISTORY_2025 : removed ? WITHOUT_DENTAL : OPEN_2026)),
    createBudget: vi.fn(),
    updateBudget: vi.fn(),
    deleteBudget: vi.fn(() => { removed = true; return Promise.resolve({ budget_id: 'b-fsa001-dental', category: 'Dental' }); }),
    ...overrides,
  };
}

function open(api, search = `?user_id=${USER_ID}&account_id=FSA001&year=2026`) {
  return render(<BudgetSetupPage userId={USER_ID} asOf={AS_OF} search={search} api={api} navigate={vi.fn()} />);
}

async function editDental(user) {
  await user.click(await screen.findByRole('button', { name: 'Edit Dental budget' }));
  return screen.getByRole('region', { name: 'Edit Dental budget' });
}

describe('Remove budget', () => {
  it('sits next to Cancel and asks to confirm before removing', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    open(api);
    const form = await editDental(user);
    await user.click(within(form).getByRole('button', { name: 'Remove budget' }));
    expect(api.deleteBudget).not.toHaveBeenCalled();
    const confirm = within(form).getByRole('group', { name: 'Remove the Dental budget?' });
    expect(confirm).toHaveTextContent('Remove the Dental budget for 2026?');
    expect(within(form).queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('"Keep budget" goes back to the edit form without removing', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    open(api);
    const form = await editDental(user);
    await user.click(within(form).getByRole('button', { name: 'Remove budget' }));
    await user.click(within(form).getByRole('button', { name: 'Keep budget' }));
    expect(api.deleteBudget).not.toHaveBeenCalled();
    expect(within(form).getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
  });

  it('"Yes, remove" deletes it, says so and reloads the list without it', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    open(api);
    const form = await editDental(user);
    await user.click(within(form).getByRole('button', { name: 'Remove budget' }));
    await user.click(within(form).getByRole('button', { name: 'Yes, remove' }));
    expect(api.deleteBudget).toHaveBeenCalledWith({ userId: USER_ID, budgetId: 'b-fsa001-dental', asOf: AS_OF });
    expect(await screen.findByText(/Removed the Dental budget\./)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('setup-b-fsa001-dental')).not.toBeInTheDocument());
    // the card turns into "Budget removed" with a red wave; Done brings the New budget form back
    const done = screen.getByRole('region', { name: 'Budget removed' });
    expect(screen.getByTestId('distortion-wave')).toHaveAttribute('data-revealed', 'true');
    expect(screen.getByTestId('distortion-wave')).toHaveAttribute('data-palette', '#e5484d');
    await user.click(within(done).getByRole('button', { name: 'Done' }));
    expect(screen.getByTestId('distortion-wave')).toHaveAttribute('data-revealed', 'false');
    expect(screen.getByRole('region', { name: 'New budget' })).toBeInTheDocument();
  });

  it('a refused remove shows the reason in the form', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    open(makeApi({ deleteBudget: vi.fn(() => Promise.reject(new ApiError(0, 'Network error'))) }));
    const form = await editDental(user);
    await user.click(within(form).getByRole('button', { name: 'Remove budget' }));
    await user.click(within(form).getByRole('button', { name: 'Yes, remove' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent("Can't reach the CareWise server.");
    expect(screen.getByTestId('setup-b-fsa001-dental')).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('a new budget has no Remove button', async () => {
    open(makeApi({ fetchBudgetSetup: vi.fn(() => Promise.resolve({ ...OPEN_2026, budgets: [] })) }));
    const form = await screen.findByRole('region', { name: 'New budget' });
    expect(within(form).queryByRole('button', { name: 'Remove budget' })).not.toBeInTheDocument();
  });

  it('deleteBudget sends DELETE with the user and date', async () => {
    clearErrorLog();
    const fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ budget_id: 'b1', category: 'Dental' }) }));
    vi.stubGlobal('fetch', fetch);
    await deleteBudget({ userId: 'u1', budgetId: 'b1', asOf: AS_OF });
    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:8000/api/budgets/b1?user_id=u1&as_of=2026-10-16', { method: 'DELETE' });
    vi.unstubAllGlobals();
  });
});

describe('history plan years are read-only', () => {
  it('switching to a past year disables every Edit button and says why', async () => {
    const user = userEvent.setup();
    open(makeApi());
    await screen.findByTestId('setup-b-fsa001-dental');
    await user.selectOptions(screen.getByLabelText('Plan year'), '2025');
    const notes = await screen.findAllByRole('note');
    expect(notes[0]).toHaveTextContent("2025 is a history year. Its budgets can't be added, edited or removed.");
    screen.getAllByRole('button', { name: /^Edit / }).forEach((b) => {
      expect(b).toBeDisabled();
      expect(b).toHaveAttribute('title', "History year budgets can't be edited");
    });
  });

  it('a past year has no New budget form, only a note saying why', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    open(api);
    await screen.findByTestId('setup-b-fsa001-dental');
    await user.selectOptions(screen.getByLabelText('Plan year'), '2025');
    const panel = await screen.findByRole('region', { name: 'New budget' });
    await waitFor(() => expect(within(panel).getByRole('note'))
      .toHaveTextContent('The 2025 plan year has ended, so no new budgets can be added to it.'));
    expect(within(panel).queryByRole('button', { name: 'Create budget' })).not.toBeInTheDocument();
    expect(within(panel).queryByLabelText('Budget amount ($)')).not.toBeInTheDocument();
    expect(api.createBudget).not.toHaveBeenCalled();
  });

  it('the current year stays editable', async () => {
    open(makeApi());
    await screen.findByTestId('setup-b-fsa001-dental');
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    screen.getAllByRole('button', { name: /^Edit / }).forEach((b) => expect(b).toBeEnabled());
  });

  it('a link to a history budget does not open it for editing', async () => {
    open(makeApi(), `?user_id=${USER_ID}&account_id=FSA001&year=2025&budget_id=b-fsa001-dental-2025`);
    await screen.findAllByRole('note');
    expect(screen.queryByRole('region', { name: /^Edit / })).not.toBeInTheDocument();
  });

  it('if the backend still refuses an edit, its message is shown', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const message = "History year budgets can't be edited. The 2026 plan year ended on Dec 31, 2026.";
    open(makeApi({ updateBudget: vi.fn(() => Promise.reject(new ApiError(422, message))) }));
    const form = await editDental(user);
    await user.click(within(form).getByRole('button', { name: 'Save changes' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent(message);
    vi.restoreAllMocks();
  });

  it('the dashboard shows Edit links for the current year only', async () => {
    const pastWithBudgets = { ...FSA001_2025, budgets: FSA001_2026.budgets.map((b) => ({ ...b, budget_id: `${b.budget_id}-2025` })) };
    render(<Dashboard userId={USER_ID} navigate={vi.fn()} api={{
      fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
      fetchDashboard: vi.fn(({ year }) => Promise.resolve(year === 2025 ? pastWithBudgets : FSA001_2026)),
    }} />);
    expect(await screen.findByRole('link', { name: 'Edit Dental budget' })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Plan year' }), '2025');
    await waitFor(() => expect(screen.getByTestId('balance-spent')).toHaveTextContent('$1,840'));
    expect(screen.queryByRole('link', { name: /^Edit / })).not.toBeInTheDocument();
  });
});

describe('Budget setup category names link to their products', () => {
  it('in the current year each category name opens its Products page', async () => {
    open(makeApi(), `?user_id=${USER_ID}&account_id=FSA001&year=2026&as_of=${AS_OF}`);
    const dental = await screen.findByRole('link', { name: 'Dental' });
    expect(dental).toHaveAttribute('href',
      `/products?user_id=${USER_ID}&as_of=${AS_OF}&account_id=FSA001&budget_id=b-fsa001-dental`);
    expect(dental).toHaveClass('budgets__name-link');
  });

  it('a history year has no product links', async () => {
    const user = userEvent.setup();
    open(makeApi());
    await screen.findByRole('link', { name: 'Dental' });
    await user.selectOptions(screen.getByLabelText('Plan year'), '2025');
    await screen.findAllByRole('note');
    expect(screen.queryByRole('link', { name: 'Dental' })).not.toBeInTheDocument();
  });
});

describe('Budget setup: no product link at $0 left', () => {
  it('an overspent budget name is plain text', async () => {
    const overspent = { ...OPEN_2026, budgets: OPEN_2026.budgets.map((b) => (b.budget_id === 'b-fsa001-dental'
      ? { ...b, spent: 450, remaining: 0, exceeded: true, over_by: 50 } : b)) };
    open(makeApi({ fetchBudgetSetup: vi.fn(() => Promise.resolve(overspent)) }));
    await screen.findByTestId('setup-b-fsa001-dental');
    expect(screen.queryByRole('link', { name: 'Dental' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link').some((a) => a.classList.contains('budgets__name-link'))).toBe(true);
  });
});
