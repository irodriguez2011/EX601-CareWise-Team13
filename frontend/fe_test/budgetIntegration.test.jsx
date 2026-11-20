// Budget, dashboard and products working together: overspent budgets never show a negative
// "left", every current-year budget on the dashboard links to its products, and the selected
// account follows the user from page to page.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BudgetList from '../src/components/BudgetList';
import BudgetSetupPage from '../src/components/BudgetSetupPage';
import Dashboard from '../src/components/Dashboard';
import Sidebar from '../src/components/Sidebar';
import BudgetSummary from '../src/components/products/BudgetSummary';
import PlanPanel from '../src/components/products/PlanPanel';
import ProductsPage from '../src/components/products/ProductsPage';
import { formatLeft } from '../src/utils/format';
import { ACCOUNTS, FSA001_2025, FSA001_2026, FSA002_GRACE, FSA005_EXCEEDED, USER_ID } from './fixtures';
import { SETUP_2026 } from './budgetFixtures';

// These tests read the Graph view (the number beside the chart); the dashboard opens on
// By category unless Graph was picked before, so start each test with Graph picked.
beforeEach(() => { window.localStorage.setItem('carewise-spending-chart', JSON.stringify('graph')); });

const OVERSPENT = { ...FSA005_EXCEEDED.budgets[0], over_by: 350 };

describe('overspent budgets: $0 left plus an explicit alert', () => {
  it('formatLeft never shows a negative amount', () => {
    expect(formatLeft(-350)).toBe('$0');
    expect(formatLeft(0)).toBe('$0');
    expect(formatLeft(42.5)).toBe('$42.50');
    expect(formatLeft(null)).toBe('—');
  });

  it('dashboard row: $0 left in red and "Over budget by $350"', () => {
    render(<BudgetList budgets={[OVERSPENT]} planYear={2026} />);
    const row = screen.getByTestId('budget-b-fsa005-dental');
    expect(screen.getByTestId('left-b-fsa005-dental')).toHaveTextContent('$0');
    expect(screen.getByTestId('left-b-fsa005-dental')).toHaveClass('is-over');
    expect(row).toHaveTextContent('$350 over');
    expect(within(row).getByRole('status')).toHaveTextContent('⚠ Over budget by $350');
  });

  it('dashboard row: a stray negative remaining still shows $0 left', () => {
    render(<BudgetList budgets={[{ ...OVERSPENT, remaining: -350 }]} planYear={2026} />);
    expect(screen.getByTestId('left-b-fsa005-dental')).toHaveTextContent('$0');
    expect(screen.getByTestId('budget-b-fsa005-dental')).not.toHaveTextContent('-$350');
  });

  it('budget setup row: says how far over the budget is', async () => {
    const setup = { ...SETUP_2026, budgets: [{ ...SETUP_2026.budgets[0], spent: 450, remaining: 0, exceeded: true, over_by: 50 }] };
    render(<BudgetSetupPage userId={USER_ID} search="?account_id=FSA001&year=2026" api={{
      fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
      fetchBudgetSetup: vi.fn(() => Promise.resolve(setup)),
      createBudget: vi.fn(), updateBudget: vi.fn(),
    }} navigate={vi.fn()} />);
    const row = await screen.findByTestId('setup-b-fsa001-dental');
    expect(row).toHaveTextContent('$450 of $400 · $0 left');
    expect(row).toHaveTextContent('Over budget by $50');
  });

  it('products summary: Remaining $0.00 in red with an over-budget alert', () => {
    render(<BudgetSummary backHref="/" budget={{
      category_name: 'Dental', year: 2026, amount: '500.00', spent: '850.00', remaining: '0.00',
      planned: '0.00', left_after_plan: '0.00', exceeded: true, over_by: '350.00',
    }} />);
    expect(screen.getByTestId('stat-remaining')).toHaveTextContent('$0.00');
    expect(screen.getByTestId('stat-remaining')).toHaveClass('is-over');
    expect(screen.getByTestId('over-budget')).toHaveTextContent('Over budget by $350.00.');
  });

  it('products summary: no alert for a budget with money left', () => {
    render(<BudgetSummary backHref="/" budget={{
      category_name: 'Dental', year: 2026, amount: '400.00', spent: '300.00', remaining: '100.00',
      planned: '0.00', left_after_plan: '100.00', exceeded: false, over_by: '0.00',
    }} />);
    expect(screen.getByTestId('stat-remaining')).toHaveClass('is-remaining');
    expect(screen.queryByTestId('over-budget')).not.toBeInTheDocument();
  });

  it('plan panel shows neither the quantity rule nor the estimated-cost note', () => {
    render(<PlanPanel purchases={[]} budget={{
      category_name: 'Dental', remaining: '100.00', planned: '0.00', left_after_plan: '100.00' }} />);
    expect(screen.queryByText(/Quantity must be at least/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Estimated cost = price × quantity/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nothing is purchased here/)).not.toBeInTheDocument();
  });
});

describe('dashboard category names link to their products (Remaining view only)', () => {
  function makeApi() {
    const pastWithBudgets = { ...FSA001_2025, budgets: FSA001_2026.budgets.map((b) => ({ ...b, budget_id: `${b.budget_id}-2025` })) };
    return {
      fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
      fetchDashboard: vi.fn(({ year }) => Promise.resolve(year === 2025 ? pastWithBudgets : FSA001_2026)),
    };
  }

  it('on the Spent view, category names are plain text (no product links)', async () => {
    render(<Dashboard userId={USER_ID} search="?as_of=2026-10-16" api={makeApi()} navigate={vi.fn()} />);
    await screen.findByTestId('budget-b-fsa001-dental');
    expect(screen.getByRole('tab', { name: 'Spent' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('link', { name: 'Dental' })).not.toBeInTheDocument();
  });

  it('on the Remaining view of the current year, names with money left open their products', async () => {
    render(<Dashboard userId={USER_ID} search="?as_of=2026-10-16" api={makeApi()} navigate={vi.fn()} />);
    await screen.findByTestId('budget-b-fsa001-dental');
    await userEvent.click(screen.getByRole('tab', { name: 'Remaining' }));
    const dental = await screen.findByRole('link', { name: 'Dental' });
    expect(dental).toHaveAttribute('href',
      `/products?as_of=2026-10-16&user_id=${USER_ID}&account_id=FSA001&budget_id=b-fsa001-dental`);
    const names = within(screen.getByRole('region', { name: 'Category budgets' })).getAllByRole('link')
      .filter((a) => a.classList.contains('budgets__name-link'));
    expect(names).toHaveLength(FSA001_2026.budgets.filter((b) => b.remaining > 0).length);
  });

  it('a budget with $0 left has no name link, same as the shopping icon', () => {
    render(<BudgetList budgets={[OVERSPENT]} planYear={2026}
      productsHref={() => '/products'} categoryHref={() => '/products'} />);
    expect(screen.queryByRole('link', { name: 'Dental' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Eligible Products/ })).not.toBeInTheDocument();
  });

  it('past plan years have no product links', async () => {
    render(<Dashboard userId={USER_ID} search="?as_of=2026-10-16" api={makeApi()} navigate={vi.fn()} />);
    await screen.findByTestId('budget-b-fsa001-dental');
    await userEvent.click(screen.getByRole('tab', { name: 'Remaining' }));
    await screen.findByRole('link', { name: 'Dental' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Plan year' }), '2025');
    await waitFor(() => expect(screen.getByTestId('balance-remaining')).toHaveTextContent('$160'));  // still Remaining
    expect(screen.queryByRole('link', { name: 'Dental' })).not.toBeInTheDocument();
  });
});

describe('the selected account follows the user across pages', () => {
  function dashboardApi() {
    return {
      fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
      fetchDashboard: vi.fn(({ accountId }) => Promise.resolve(accountId === 'FSA002' ? FSA002_GRACE : FSA001_2026)),
    };
  }

  it('sidebar links carry the account the page shows', () => {
    render(<Sidebar active="dashboard" search="?user_id=u1&as_of=2026-10-16" accountId="FSA002" />);
    expect(screen.getByRole('link', { name: /Budget setup/ }))
      .toHaveAttribute('href', '/budget-setup?user_id=u1&as_of=2026-10-16&account_id=FSA002');
    expect(screen.getByRole('link', { name: /Products/ }))
      .toHaveAttribute('href', '/products?user_id=u1&as_of=2026-10-16&account_id=FSA002');
  });

  it('switching account on the dashboard updates the URL, the sidebar and every budget link', async () => {
    const navigate = vi.fn();
    render(<Dashboard userId={USER_ID} search={`?user_id=${USER_ID}`} api={dashboardApi()} navigate={navigate} />);
    await screen.findByTestId('budget-b-fsa001-dental');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Account' }), 'FSA002');
    expect(navigate).toHaveBeenCalledWith(`/?user_id=${USER_ID}&account_id=FSA002`);
    await waitFor(() => expect(screen.getByRole('link', { name: /Budget setup/ }))
      .toHaveAttribute('href', `/budget-setup?user_id=${USER_ID}&account_id=FSA002`));
    expect(screen.getByRole('link', { name: '+ Set up a budget' }).getAttribute('href')).toContain('account_id=FSA002');
  });

  it('switching account on budget setup updates the URL', async () => {
    const navigate = vi.fn();
    render(<BudgetSetupPage userId={USER_ID} search={`?user_id=${USER_ID}&account_id=FSA001&year=2026`} navigate={navigate} api={{
      fetchAccounts: vi.fn(() => Promise.resolve(ACCOUNTS)),
      fetchBudgetSetup: vi.fn(() => Promise.resolve(SETUP_2026)),
      createBudget: vi.fn(), updateBudget: vi.fn(),
    }} />);
    await screen.findByTestId('setup-b-fsa001-dental');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Account' }), 'FSA002');
    expect(navigate).toHaveBeenCalledWith(`/budget-setup?user_id=${USER_ID}&account_id=FSA002`);
    expect(screen.getByRole('link', { name: '← Back to dashboard' }))
      .toHaveAttribute('href', `/?user_id=${USER_ID}&account_id=FSA002`);
  });

  describe('Products', () => {
    const BUDGETS = [
      { account_id: 'FSA001', account_number: '****4821', budget_id: 'b-fsa001-dental', category_name: 'Dental', year: 2026 },
      { account_id: 'FSA002', account_number: '****7730', budget_id: 'b-fsa002-vision', category_name: 'Vision', year: 2026 },
    ];
    const page = (accountId, budgetId, category) => ({
      account: { account_id: accountId, account_number: accountId === 'FSA002' ? '****7730' : '****4821' },
      budget: { budget_id: budgetId, category_name: category, year: 2026, amount: '100.00', spent: '0.00',
        remaining: '100.00', planned: '0.00', left_after_plan: '100.00', exceeded: false, over_by: '0.00' },
      products: [], planned_purchases: [],
    });
    const api = () => ({
      fetchMyBudgets: vi.fn(() => Promise.resolve(BUDGETS)),
      fetchProductsPage: vi.fn(({ accountId, budgetId }) => Promise.resolve(
        page(accountId, budgetId, budgetId.includes('vision') ? 'Vision' : 'Dental'))),
      addPlannedPurchase: vi.fn(),
    });

    it("opened from the menu with an account, it opens that account's first budget", async () => {
      const navigate = vi.fn();
      render(<ProductsPage userId={USER_ID} search={`?user_id=${USER_ID}&account_id=FSA002`} api={api()} navigate={navigate} />);
      expect(await screen.findByRole('heading', { name: /Vision budget · 2026/ })).toBeInTheDocument();
      expect(navigate).toHaveBeenCalledWith(`/products?user_id=${USER_ID}&account_id=FSA002&budget_id=b-fsa002-vision`);
    });

    it('"Back to dashboard" returns to the account of the budget shown', async () => {
      render(<ProductsPage userId={USER_ID} search={`?user_id=${USER_ID}&account_id=FSA002&budget_id=b-fsa002-vision`}
        api={api()} navigate={vi.fn()} />);
      await screen.findByRole('heading', { name: /Vision budget/ });
      expect(screen.getByRole('link', { name: '← Back to dashboard' }))
        .toHaveAttribute('href', `/?user_id=${USER_ID}&account_id=FSA002`);
      expect(screen.getByRole('link', { name: /Budget setup/ }))
        .toHaveAttribute('href', `/budget-setup?user_id=${USER_ID}&account_id=FSA002`);
    });
  });
});
