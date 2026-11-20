import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App';
import { ApiError } from '../src/api/dashboardApi';
import ProductsPage from '../src/components/products/ProductsPage';

// Same numbers as the Checkpoint 1 Screen 3 wireframe (Dental 2026).
const PAGE = {
  account: { account_id: 'FSA001', account_number: '****4821' },
  budget: {
    budget_id: 'b-fsa001-dental', category_id: 'c-dental', category_name: 'Dental', year: 2026,
    amount: '400.00', spent: '300.00', remaining: '100.00', planned: '57.97', left_after_plan: '42.03',
  },
  products: [
    { product_id: 'p-night-guard', name: 'Dental night guard', description: 'Custom-fit guard', price: '39.99', max_quantity_that_fits: 1 },
    { product_id: 'p-cold-sore', name: 'Cold sore treatment', description: 'Cream, 2 g tube', price: '17.99', max_quantity_that_fits: 2 },
  ],
  planned_purchases: [
    { purchase_id: 'pp1', product_id: 'p-night-guard', name: 'Dental night guard', price: '39.99', quantity: 1, estimated_cost: '39.99' },
    { purchase_id: 'pp2', product_id: 'p-pain-gel', name: 'Tooth pain relief gel', price: '8.99', quantity: 2, estimated_cost: '17.98' },
  ],
};
const SEARCH = '?user_id=u00122344&account_id=FSA001&budget_id=b-fsa001-dental';

const BUDGETS = [
  { account_id: 'FSA001', account_number: '****4821', budget_id: 'b-fsa001-dental', category_id: 'c-dental', category_name: 'Dental', year: 2026 },
  { account_id: 'FSA001', account_number: '****4821', budget_id: 'b-fsa001-vision', category_id: 'c-vision', category_name: 'Vision', year: 2026 },
];

const VISION_PAGE = {
  ...PAGE,
  budget: {
    ...PAGE.budget, budget_id: 'b-fsa001-vision', category_id: 'c-vision', category_name: 'Vision',
    amount: '250.00', spent: '150.00', remaining: '100.00', planned: '0.00', left_after_plan: '100.00',
  },
  products: [
    { product_id: 'p-reading-glasses', name: 'Reading glasses', description: '+1.50, 2 pack', price: '19.99', max_quantity_that_fits: 5 },
  ],
  planned_purchases: [],
};

function makeApi(overrides = {}) {
  return {
    fetchMyBudgets: vi.fn(() => Promise.resolve(BUDGETS)),
    fetchProductsPage: vi.fn(({ budgetId }) => Promise.resolve(budgetId === 'b-fsa001-vision' ? VISION_PAGE : PAGE)),
    addPlannedPurchase: vi.fn(() => Promise.resolve(PAGE)),
    changePlannedQuantity: vi.fn(() => Promise.resolve(PAGE)),
    removePlannedPurchase: vi.fn(() => Promise.resolve(PAGE)),
    ...overrides,
  };
}

function renderPage(api = makeApi(), search = SEARCH, navigate = vi.fn()) {
  render(<ProductsPage userId="u00122344" asOf="2026-11-17" search={search} api={api} navigate={navigate} />);
  return api;
}

describe('Products page (Screen 3, MVP: FR-11, FR-14, FR-15)', () => {
  it('opens for the budget in the URL and shows its numbers (FR-11)', async () => {
    const api = renderPage();
    expect(await screen.findByRole('heading', { name: /Dental budget · 2026/ })).toBeInTheDocument();
    expect(api.fetchProductsPage).toHaveBeenCalledWith({
      userId: 'u00122344', accountId: 'FSA001', budgetId: 'b-fsa001-dental',
    });
    expect(screen.getByTestId('stat-budget')).toHaveTextContent('$400.00');
    expect(screen.getByTestId('stat-spent')).toHaveTextContent('$300.00');
    expect(screen.getByTestId('stat-remaining')).toHaveTextContent('$100.00');
    expect(screen.getByTestId('stat-planned')).toHaveTextContent('$57.97');
    expect(screen.getByText('FSA · ****4821')).toBeInTheDocument();
  });

  it('lists the products with price and FSA eligible badge', async () => {
    renderPage();
    const list = await screen.findByRole('region', { name: 'Eligible products' });
    expect(within(list).getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
      .toEqual(['Dental night guard', 'Cold sore treatment']);
    expect(within(list).getAllByText('✓ FSA eligible')).toHaveLength(2);
  });

  it('shows each planned cost, total planned and left after plan (FR-15)', async () => {
    renderPage();
    const plan = await screen.findByRole('region', { name: 'Planned purchases' });
    expect(within(plan).getByText('$8.99 each')).toBeInTheDocument();
    expect(screen.getByTestId('plan-qty-p-pain-gel')).toHaveValue('2');
    expect(within(plan).getByText('$17.98')).toBeInTheDocument();
    expect(screen.getByTestId('total-planned')).toHaveTextContent('$57.97');
    expect(screen.getByTestId('left-after-plan')).toHaveTextContent('$42.03');
    expect(within(plan).queryByText(/Nothing is purchased here/)).not.toBeInTheDocument();
  });

  it('a product already in the plan has the same controls as the others, plus "In your plan × n"', async () => {
    renderPage();
    const list = await screen.findByRole('region', { name: 'Eligible products' });
    expect(within(list).getByText('✓ In your plan × 1')).toBeInTheDocument();
    expect(within(list).getByTestId('qty-p-night-guard')).toHaveValue('1');
    expect(within(list).getByRole('button', { name: 'Add 1 Dental night guard to budget' }))
      .toHaveTextContent('+ Add to budget');
    expect(within(list).getByTestId('fit-p-night-guard')).toBeInTheDocument();
  });

  it('adding a product already in the plan adds on top, quietly', async () => {
    const api = renderPage(makeApi({
      addPlannedPurchase: vi.fn(() => Promise.resolve({
        ...PAGE,
        planned_purchases: [{ ...PAGE.planned_purchases[0], quantity: 3 }, PAGE.planned_purchases[1]],
        message: 'Dental night guard was already in this budget. Quantity increased from 1 to 3.',
      })),
    }));
    const list = await screen.findByRole('region', { name: 'Eligible products' });
    await userEvent.click(within(list).getByRole('button', { name: 'Increase quantity of Dental night guard' }));
    await userEvent.click(within(list).getByRole('button', { name: 'Add 2 Dental night guard to budget' }));
    expect(api.addPlannedPurchase).toHaveBeenCalledWith(expect.objectContaining({
      productId: 'p-night-guard', quantity: 2 }));
    expect(await screen.findByText('✓ In your plan × 3')).toBeInTheDocument();
    expect(screen.queryByText(/Quantity increased/)).not.toBeInTheDocument();
  });

  it('says whether the chosen quantity fits what is left (ADR-0003)', async () => {
    renderPage();
    await screen.findByRole('region', { name: 'Eligible products' });
    const plus = screen.getByRole('button', { name: 'Increase quantity of Cold sore treatment' });
    await userEvent.click(plus);                                          // 2 x 17.99 = 35.98
    expect(screen.getByTestId('fit-p-cold-sore')).toHaveTextContent('Fits what is left');
    await userEvent.click(plus);                                          // 3 x 17.99 = 53.97
    expect(screen.getByTestId('fit-p-cold-sore')).toHaveTextContent('Over plan by $11.94');
  });

  it('adds with the chosen quantity and shows the result and message (FR-14)', async () => {
    const updated = {
      ...PAGE,
      budget: { ...PAGE.budget, planned: '93.95', left_after_plan: '6.05' },
      message: 'Added Cold sore treatment × 2 to this budget.',
    };
    const api = renderPage(makeApi({ addPlannedPurchase: vi.fn(() => Promise.resolve(updated)) }));
    await screen.findByRole('region', { name: 'Eligible products' });
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity of Cold sore treatment' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add 2 Cold sore treatment to budget' }));
    expect(api.addPlannedPurchase).toHaveBeenCalledWith({
      userId: 'u00122344', accountId: 'FSA001', budgetId: 'b-fsa001-dental',
      productId: 'p-cold-sore', quantity: 2, asOf: '2026-11-17',
    });
    expect(await screen.findByText('Added Cold sore treatment × 2 to this budget.')).toBeInTheDocument();
    expect(screen.getByTestId('left-after-plan')).toHaveTextContent('$6.05');
    expect(screen.getByTestId('qty-p-cold-sore')).toHaveValue('1');   // stepper resets
  });

  it('shows the domain rule message when an add is refused', async () => {
    const api = makeApi({
      addPlannedPurchase: vi.fn(() => Promise.reject(new ApiError(400, 'Only FSA-eligible products can be added.'))),
    });
    renderPage(api);
    await screen.findByRole('region', { name: 'Eligible products' });
    await userEvent.click(screen.getByRole('button', { name: 'Add 1 Cold sore treatment to budget' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only FSA-eligible products can be added.');
  });

  it('shows "over budget after plan" when the plan goes past the budget', async () => {
    const over = { ...PAGE, budget: { ...PAGE.budget, left_after_plan: '-29.98' } };
    renderPage(makeApi({ fetchProductsPage: vi.fn(() => Promise.resolve(over)) }));
    expect(await screen.findByText('Over budget after plan')).toBeInTheDocument();
    expect(screen.getByTestId('left-after-plan')).toHaveTextContent('$29.98');
  });

  it('an unknown budget shows "not found"', async () => {
    renderPage(makeApi({ fetchProductsPage: vi.fn(() => Promise.reject(new ApiError(404, 'not found: b-nope'))) }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This budget was not found.');
  });

  it('while an add is saving, the button says "Adding…" and a second click does nothing', async () => {
    let finish;
    const api = makeApi({ addPlannedPurchase: vi.fn(() => new Promise((resolve) => { finish = resolve; })) });
    renderPage(api);
    await screen.findByRole('region', { name: 'Eligible products' });
    const button = screen.getByRole('button', { name: 'Add 1 Cold sore treatment to budget' });
    await userEvent.click(button);
    expect(button).toHaveTextContent('Adding…');
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(api.addPlannedPurchase).toHaveBeenCalledTimes(1);
    finish(PAGE);
    await waitFor(() => expect(button).toBeEnabled());
  });

  it('a failed add keeps the plan as it was', async () => {
    renderPage(makeApi({ addPlannedPurchase: vi.fn(() => Promise.reject(new ApiError(0, 'Network error'))) }));
    await screen.findByRole('region', { name: 'Eligible products' });
    await userEvent.click(screen.getByRole('button', { name: 'Add 1 Cold sore treatment to budget' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the CareWise server");
    expect(screen.getByTestId('total-planned')).toHaveTextContent('$57.97');
    expect(screen.getByTestId('left-after-plan')).toHaveTextContent('$42.03');
  });

  it('a product with no price limit always fits', async () => {
    const free = { ...PAGE, products: [{ ...PAGE.products[1], max_quantity_that_fits: null }] };
    renderPage(makeApi({ fetchProductsPage: vi.fn(() => Promise.resolve(free)) }));
    await screen.findByRole('region', { name: 'Eligible products' });
    expect(screen.getByTestId('fit-p-cold-sore')).toHaveTextContent('Fits what is left');
  });

  it('a budget with no eligible products says so', async () => {
    renderPage(makeApi({ fetchProductsPage: vi.fn(() => Promise.resolve({ ...PAGE, products: [] })) }));
    expect(await screen.findByText('No eligible products in this category yet.')).toBeInTheDocument();
  });

  it("another user's budget shows an access message, not data", async () => {
    renderPage(makeApi({ fetchProductsPage: vi.fn(() => Promise.reject(new ApiError(403, 'user may not view this account'))) }));
    expect(await screen.findByRole('alert')).toHaveTextContent("You don't have access to this budget.");
    expect(screen.queryByRole('region', { name: 'Eligible products' })).not.toBeInTheDocument();
  });

});

// Budget picker: behaviour as the user sees it (ADR-0003, "How the page opens").
describe('Budget picker', () => {
  const picker = () => screen.getByRole('combobox', { name: 'Budget' });

  it('from the menu (no budget in the URL) opens the first budget and puts it in the URL', async () => {
    const navigate = vi.fn();
    const api = renderPage(makeApi(), '?user_id=u00122344', navigate);
    expect(await screen.findByRole('heading', { name: /Dental budget · 2026/ })).toBeInTheDocument();
    expect(api.fetchMyBudgets).toHaveBeenCalledWith({ userId: 'u00122344', asOf: '2026-11-17' });
    expect(api.fetchProductsPage).toHaveBeenCalledWith({
      userId: 'u00122344', accountId: 'FSA001', budgetId: 'b-fsa001-dental',
    });
    expect(navigate).toHaveBeenCalledWith(
      '/products?user_id=u00122344&account_id=FSA001&budget_id=b-fsa001-dental');
    expect(screen.queryByText(/Open Products from a budget/)).not.toBeInTheDocument();
  });

  it("lists the user's budgets and shows the one being planned", async () => {
    renderPage();
    await screen.findByRole('heading', { name: /Dental budget · 2026/ });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Dental · 2026', 'Vision · 2026']);
    expect(picker()).toHaveValue('b-fsa001-dental');
  });

  it('opened from a budget link, it shows that budget and leaves the URL alone', async () => {
    const navigate = vi.fn();
    const search = '?user_id=u00122344&account_id=FSA001&budget_id=b-fsa001-vision';
    const api = renderPage(makeApi(), search, navigate);
    expect(await screen.findByRole('heading', { name: /Vision budget · 2026/ })).toBeInTheDocument();
    expect(picker()).toHaveValue('b-fsa001-vision');
    expect(api.fetchProductsPage).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("choosing another budget shows that budget's products, numbers and plan", async () => {
    const navigate = vi.fn();
    renderPage(makeApi(), SEARCH, navigate);
    await screen.findByRole('heading', { name: /Dental budget · 2026/ });
    await userEvent.selectOptions(picker(), 'b-fsa001-vision');
    expect(await screen.findByRole('heading', { name: /Vision budget · 2026/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reading glasses' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Dental night guard' })).not.toBeInTheDocument();
    expect(screen.getByTestId('stat-budget')).toHaveTextContent('$250.00');
    expect(screen.getByText('Nothing planned yet. Add a product to start your plan.')).toBeInTheDocument();
    expect(navigate).toHaveBeenLastCalledWith(
      '/products?user_id=u00122344&account_id=FSA001&budget_id=b-fsa001-vision');
  });

  it('switching budgets clears the last "added" message and resets quantities', async () => {
    const api = makeApi({
      addPlannedPurchase: vi.fn(() => Promise.resolve({ ...PAGE, message: 'Added Cold sore treatment × 2 to this budget.' })),
    });
    renderPage(api);
    await screen.findByRole('region', { name: 'Eligible products' });
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity of Cold sore treatment' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add 2 Cold sore treatment to budget' }));
    expect(await screen.findByText('Added Cold sore treatment × 2 to this budget.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity of Cold sore treatment' }));

    await userEvent.selectOptions(picker(), 'b-fsa001-vision');
    await screen.findByRole('heading', { name: /Vision budget/ });
    expect(screen.queryByText(/Added Cold sore treatment/)).not.toBeInTheDocument();

    await userEvent.selectOptions(picker(), 'b-fsa001-dental');
    await screen.findByRole('heading', { name: /Dental budget/ });
    expect(screen.getByTestId('qty-p-cold-sore')).toHaveValue('1');
  });

  it('adding after switching saves to the newly chosen budget', async () => {
    const api = makeApi({ addPlannedPurchase: vi.fn(() => Promise.resolve(VISION_PAGE)) });
    renderPage(api);
    await screen.findByRole('heading', { name: /Dental budget/ });
    await userEvent.selectOptions(picker(), 'b-fsa001-vision');
    await screen.findByRole('heading', { name: /Vision budget/ });
    await userEvent.click(screen.getByRole('button', { name: 'Add 1 Reading glasses to budget' }));
    expect(api.addPlannedPurchase).toHaveBeenCalledWith({
      userId: 'u00122344', accountId: 'FSA001', budgetId: 'b-fsa001-vision',
      productId: 'p-reading-glasses', quantity: 1, asOf: '2026-11-17',
    });
  });

  it('names the account when the user has budgets in more than one account', async () => {
    const twoAccounts = [...BUDGETS,
      { account_id: 'FSA002', account_number: '****7730', budget_id: 'b-fsa002-dental', category_id: 'c-dental', category_name: 'Dental', year: 2026 }];
    renderPage(makeApi({ fetchMyBudgets: vi.fn(() => Promise.resolve(twoAccounts)) }));
    await screen.findByRole('heading', { name: /Dental budget/ });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Dental · 2026 · FSA ****4821', 'Vision · 2026 · FSA ****4821', 'Dental · 2026 · FSA ****7730']);
  });

  it('with no budgets yet, it says so and links to budget setup instead of loading a page', async () => {
    const api = renderPage(makeApi({ fetchMyBudgets: vi.fn(() => Promise.resolve([])) }), '?user_id=u00122344');
    expect(await screen.findByText(/don't have any budgets for this plan year yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to budget setup' }))
      .toHaveAttribute('href', '/budget-setup?user_id=u00122344');
    expect(screen.queryByRole('combobox', { name: 'Budget' })).not.toBeInTheDocument();
    expect(api.fetchProductsPage).not.toHaveBeenCalled();
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
  });

  it("a budget in the URL that isn't the user's shows the access message and no preselected budget", async () => {
    const search = '?user_id=u00122344&account_id=FSA005&budget_id=b-fsa005-dental';
    renderPage(makeApi({
      fetchProductsPage: vi.fn(() => Promise.reject(new ApiError(403, 'user may not view this account'))),
    }), search);
    expect(await screen.findByRole('alert')).toHaveTextContent("You don't have access to this budget.");
    expect(picker()).toHaveValue('');
    expect(screen.getByRole('option', { name: 'Choose a budget' })).toBeDisabled();
  });

  it('after an access error, choosing one of your own budgets shows it', async () => {
    const search = '?user_id=u00122344&account_id=FSA005&budget_id=b-fsa005-dental';
    renderPage(makeApi({
      fetchProductsPage: vi.fn(({ budgetId }) => (budgetId === 'b-fsa005-dental'
        ? Promise.reject(new ApiError(403, 'user may not view this account'))
        : Promise.resolve(PAGE))),
    }), search);
    await screen.findByRole('alert');
    await userEvent.selectOptions(picker(), 'b-fsa001-dental');
    expect(await screen.findByRole('heading', { name: /Dental budget · 2026/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('if the budget list cannot load, it says the server is unreachable', async () => {
    renderPage(makeApi({ fetchMyBudgets: vi.fn(() => Promise.reject(new ApiError(0, 'Network error'))) }),
      '?user_id=u00122344');
    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the CareWise server");
  });
});

describe('App routing to Products', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubBackend() {
    const fetchMock = vi.fn((url) => Promise.resolve({
      ok: true, json: () => Promise.resolve(String(url).includes('/api/products/budgets') ? BUDGETS : PAGE),
    }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('/products opens the Products page for the budget in the URL', async () => {
    const fetchMock = stubBackend();
    render(<App location={{ pathname: '/products', search: SEARCH }} />);
    expect(await screen.findByRole('heading', { name: /Dental budget · 2026/ })).toBeInTheDocument();
    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.some((u) => u.includes(
      '/api/products/page?user_id=u00122344&account_id=FSA001&budget_id=b-fsa001-dental'))).toBe(true);
  });

  it('/products from the menu asks for the budgets of the test user and date in the URL', async () => {
    const fetchMock = stubBackend();
    render(<App location={{ pathname: '/products', search: '?user_id=u00122344&as_of=2026-11-17' }} />);
    expect(await screen.findByRole('heading', { name: /Dental budget · 2026/ })).toBeInTheDocument();
    await waitFor(() => expect(fetchMock.mock.calls.map(([u]) => String(u)))
      .toContain('http://127.0.0.1:8000/api/products/budgets?user_id=u00122344&as_of=2026-11-17'));
  });
});

describe('Products page: past plan years (same history as the dashboard)', () => {
  const HISTORY = [
    { ...BUDGETS[0], current: true },
    { ...BUDGETS[1], current: true },
    ...[2025, 2024, 2023].map((year) => ({
      account_id: 'FSA001', account_number: '****4821', budget_id: `b-fsa001-${year}-dental`,
      category_id: 'c-dental', category_name: 'Dental', year, current: false,
    })),
  ];
  const PAST_PAGE = {
    ...PAGE,
    budget: { ...PAGE.budget, budget_id: 'b-fsa001-2023-dental', year: 2023 },
    planned_purchases: [],
  };
  const historyApi = () => makeApi({
    fetchMyBudgets: vi.fn(() => Promise.resolve(HISTORY)),
    fetchProductsPage: vi.fn(({ budgetId }) => Promise.resolve(
      budgetId === 'b-fsa001-2023-dental' ? PAST_PAGE : PAGE)),
  });

  it('shows the current year and up to 3 earlier years, back to 2023', async () => {
    renderPage(historyApi());
    const years = await screen.findByRole('group', { name: 'Past years' });
    expect(years).toHaveTextContent('2026 current202520242023');
  });

  it('a member with no past years sees only the current year', async () => {
    // e.g. John Doe joined in 2026: the list has no entry with current === false
    renderPage(makeApi({
      fetchMyBudgets: vi.fn(() => Promise.resolve(BUDGETS.map((b) => ({ ...b, current: true })))),
    }));
    const years = await screen.findByRole('group', { name: 'Past years' });
    expect(within(years).getAllByRole('button').map((b) => b.textContent)).toEqual(['2026 current']);
    expect(screen.getByRole('button', { name: 'Add 1 Cold sore treatment to budget' })).toBeInTheDocument();
  });

  it('opens the same category in a past year, view-only', async () => {
    const user = userEvent.setup();
    const api = historyApi();
    const navigate = vi.fn();
    renderPage(api, SEARCH, navigate);
    const years = await screen.findByRole('group', { name: 'Past years' });
    await user.click(within(years).getByRole('button', { name: '2023' }));
    expect(await screen.findByRole('heading', { name: /Dental budget · 2023/ })).toBeInTheDocument();
    expect(api.fetchProductsPage).toHaveBeenLastCalledWith(expect.objectContaining({ budgetId: 'b-fsa001-2023-dental' }));
    expect(navigate).toHaveBeenLastCalledWith(expect.stringContaining('budget_id=b-fsa001-2023-dental'));
    expect(screen.queryByRole('button', { name: /to budget$/ })).not.toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('2023 is a past plan year');
  });
});

// FR-16: the Planned purchases panel is the cart; it is the one place the plan is changed.
describe('Products page: change or remove a planned product in the plan panel (FR-16)', () => {
  const planQty = (id) => screen.getByTestId(`plan-qty-${id}`);
  const plan = () => screen.getByRole('region', { name: 'Planned purchases' });
  const withGuardAt = (quantity, extra = {}) => ({
    ...PAGE,
    planned_purchases: [{ ...PAGE.planned_purchases[0], quantity }, PAGE.planned_purchases[1]],
    ...extra,
  });

  it('typing a quantity before adding replaces clicking + several times', async () => {
    const api = renderPage();
    await screen.findByRole('region', { name: 'Eligible products' });
    await userEvent.clear(screen.getByTestId('qty-p-cold-sore'));
    await userEvent.type(screen.getByTestId('qty-p-cold-sore'), '4');
    await userEvent.click(screen.getByRole('button', { name: 'Add 4 Cold sore treatment to budget' }));
    expect(api.addPlannedPurchase).toHaveBeenCalledWith(expect.objectContaining({ productId: 'p-cold-sore', quantity: 4 }));
  });

  it('+ on a plan row saves the new total, not an extra amount', async () => {
    const api = renderPage(makeApi({
      changePlannedQuantity: vi.fn(() => Promise.resolve(withGuardAt(2))),
    }));
    await screen.findByRole('region', { name: 'Planned purchases' });
    await userEvent.click(within(plan()).getByRole('button', { name: 'Increase quantity of Dental night guard' }));
    expect(api.changePlannedQuantity).toHaveBeenCalledWith({
      userId: 'u00122344', accountId: 'FSA001', budgetId: 'b-fsa001-dental',
      productId: 'p-night-guard', quantity: 2, asOf: '2026-11-17',
    });
    expect(api.addPlannedPurchase).not.toHaveBeenCalled();
    expect(await screen.findByText('✓ In your plan × 2')).toBeInTheDocument();  // the card follows
    expect(planQty('p-night-guard')).toHaveValue('2');
    expect(within(plan()).queryByRole('status')).not.toBeInTheDocument();      // no "changed" message
  });

  it('lowering 4 to 2 by typing saves on Enter, once', async () => {
    const start = withGuardAt(4);
    const api = renderPage(makeApi({
      fetchProductsPage: vi.fn(() => Promise.resolve(start)),
      changePlannedQuantity: vi.fn(() => Promise.resolve(withGuardAt(2))),
    }));
    await screen.findByRole('region', { name: 'Planned purchases' });
    await userEvent.clear(planQty('p-night-guard'));
    await userEvent.type(planQty('p-night-guard'), '2');
    expect(api.changePlannedQuantity).not.toHaveBeenCalled();         // nothing saved while typing
    await userEvent.keyboard('{Enter}');
    expect(api.changePlannedQuantity).toHaveBeenCalledTimes(1);
    expect(api.changePlannedQuantity).toHaveBeenCalledWith(expect.objectContaining({ quantity: 2 }));
    await waitFor(() => expect(planQty('p-night-guard')).toHaveValue('2'));
  });

  it('an empty or zero quantity puts the planned amount back and saves nothing', async () => {
    const api = renderPage();
    await screen.findByRole('region', { name: 'Planned purchases' });
    await userEvent.clear(planQty('p-night-guard'));
    await userEvent.type(planQty('p-night-guard'), '0');
    await userEvent.tab();
    expect(planQty('p-night-guard')).toHaveValue('1');
    expect(api.changePlannedQuantity).not.toHaveBeenCalled();
    expect(within(plan()).getByRole('button', { name: 'Decrease quantity of Dental night guard' })).toBeDisabled();
  });

  it('a failed change shows the error on that row and the old quantity comes back', async () => {
    renderPage(makeApi({
      changePlannedQuantity: vi.fn(() => Promise.reject(new ApiError(0, 'Network error'))),
    }));
    await screen.findByRole('region', { name: 'Planned purchases' });
    await userEvent.click(within(plan()).getByRole('button', { name: 'Increase quantity of Dental night guard' }));
    expect(await within(plan()).findByRole('alert')).toHaveTextContent("Can't reach the CareWise server");
    expect(planQty('p-night-guard')).toHaveValue('1');
    expect(screen.getByTestId('total-planned')).toHaveTextContent('$57.97');
  });

  it('a 404 on a plan row says the product left the plan (not "budget not found") and reloads', async () => {
    const api = renderPage(makeApi({
      removePlannedPurchase: vi.fn(() => Promise.reject(new ApiError(404, 'not found: p-night-guard'))),
    }));
    await screen.findByRole('region', { name: 'Planned purchases' });
    await userEvent.click(within(plan()).getByRole('button', { name: 'Remove Dental night guard from plan' }));
    const alert = await within(plan()).findByRole('alert');
    expect(alert).toHaveTextContent('This product is no longer in your plan.');
    expect(alert).not.toHaveTextContent('budget was not found');
    await waitFor(() => expect(api.fetchProductsPage).toHaveBeenCalledTimes(2));
  });

  it('a failed remove (server unreachable) shows the error on that row and keeps the item', async () => {
    renderPage(makeApi({
      removePlannedPurchase: vi.fn(() => Promise.reject(new ApiError(0, 'Network error'))),
    }));
    await screen.findByRole('region', { name: 'Planned purchases' });
    await userEvent.click(within(plan()).getByRole('button', { name: 'Remove Dental night guard from plan' }));
    expect(await within(plan()).findByRole('alert')).toHaveTextContent("Can't reach the CareWise server");
    expect(within(plan()).getByText('Dental night guard')).toBeInTheDocument();
    expect(screen.getByTestId('total-planned')).toHaveTextContent('$57.97');
    expect(within(plan()).getByRole('button', { name: 'Remove Dental night guard from plan' })).toBeEnabled();
  });

  it('the × on a plan row removes that product and its card can add it again', async () => {
    const removed = { ...PAGE, planned_purchases: [PAGE.planned_purchases[1]],
      message: 'Removed Dental night guard from this budget.' };
    const api = renderPage(makeApi({ removePlannedPurchase: vi.fn(() => Promise.resolve(removed)) }));
    await screen.findByRole('region', { name: 'Planned purchases' });
    await userEvent.click(within(plan()).getByRole('button', { name: 'Remove Dental night guard from plan' }));
    expect(api.removePlannedPurchase).toHaveBeenCalledWith({
      userId: 'u00122344', accountId: 'FSA001', budgetId: 'b-fsa001-dental', productId: 'p-night-guard', asOf: '2026-11-17',
    });
    expect(await screen.findByText('Removed Dental night guard from this budget.')).toBeInTheDocument();
    expect(within(plan()).queryByText('Dental night guard')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add 1 Dental night guard to budget' })).toBeInTheDocument();
  });

  it('a past year has no quantity boxes or × anywhere', async () => {
    const budgets = [{ ...BUDGETS[0], budget_id: 'b-fsa001-2023-dental', year: 2023, current: false }];
    const past = { ...PAGE, budget: { ...PAGE.budget, budget_id: 'b-fsa001-2023-dental', year: 2023 } };
    renderPage(makeApi({
      fetchMyBudgets: vi.fn(() => Promise.resolve(budgets)),
      fetchProductsPage: vi.fn(() => Promise.resolve(past)),
    }), '?user_id=u00122344&account_id=FSA001&budget_id=b-fsa001-2023-dental');
    await screen.findByRole('region', { name: 'Planned purchases' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(plan()).queryByRole('button')).not.toBeInTheDocument();
    expect(within(plan()).getByText('$39.99 × 1')).toBeInTheDocument();
  });
});

describe('Products page: at most 99 of one product (rule 3)', () => {
  it('the quantity box stops at 99: + is disabled and a third digit is ignored', async () => {
    renderPage();
    const list = await screen.findByRole('region', { name: 'Eligible products' });
    const box = within(list).getByTestId('qty-p-cold-sore');
    await userEvent.clear(box);
    await userEvent.type(box, '150');
    expect(box).toHaveValue('15');
    await userEvent.clear(box);
    await userEvent.type(box, '99');
    expect(within(list).getByRole('button', { name: 'Increase quantity of Cold sore treatment' })).toBeDisabled();
  });

  it('the backend refusal (category, closed year, over 99) shows its own words on the card', async () => {
    renderPage(makeApi({
      addPlannedPurchase: vi.fn(() => Promise.reject(new ApiError(400,
        'The 2026 plan year ended on Dec 31, 2026. Plans can only be changed for the current plan year.'))),
    }));
    await screen.findByRole('region', { name: 'Eligible products' });
    await userEvent.click(screen.getByRole('button', { name: 'Add 1 Cold sore treatment to budget' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The 2026 plan year ended on Dec 31, 2026.');
  });
});

describe('Products page: photos and FSA Store link (PRODUCTS-ADR-0004)', () => {
  it('each card shows its product photo from src/assets/products', async () => {
    renderPage();
    const list = await screen.findByRole('region', { name: 'Eligible products' });
    const photo = within(list).getByTestId('photo-p-night-guard');
    expect(photo.getAttribute('src')).toMatch(/p-night-guard.*\.jpg/);
    expect(photo).toHaveAttribute('alt', '');            // decorative: the name is right below
    expect(photo).toHaveAttribute('loading', 'lazy');
  });

  it('a product with no photo keeps the plain placeholder', async () => {
    const page = { ...PAGE, products: [{ ...PAGE.products[0], product_id: 'p-no-photo-yet' }] };
    renderPage(makeApi({ fetchProductsPage: vi.fn(() => Promise.resolve(page)) }));
    const list = await screen.findByRole('region', { name: 'Eligible products' });
    expect(within(list).queryByRole('img')).not.toBeInTheDocument();
    expect(within(list).getByText('image')).toBeInTheDocument();
  });

  it('a photo that fails to load falls back to the placeholder, not a broken image', async () => {
    renderPage();
    const list = await screen.findByRole('region', { name: 'Eligible products' });
    fireEvent.error(within(list).getByTestId('photo-p-night-guard'));
    expect(within(list).queryByTestId('photo-p-night-guard')).not.toBeInTheDocument();
    expect(within(list).getByText('image')).toBeInTheDocument();
    expect(within(list).getByTestId('photo-p-cold-sore')).toBeInTheDocument();   // others unaffected
  });

  it('"Find on FSA Store" searches for the product in a new tab, sending nothing about the member', async () => {
    renderPage();
    const link = await screen.findByRole('link', { name: 'Find Cold sore treatment on FSA Store (opens in a new tab)' });
    expect(link).toHaveAttribute('href', 'https://fsastore.com/search?q=Cold%20sore%20treatment');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link.getAttribute('href')).not.toMatch(/u00122344|FSA001|budget/);
  });

  it('past years still show the photo and the link (looking is fine, planning is not)', async () => {
    const budgets = [{ ...BUDGETS[0], budget_id: 'b-fsa001-2023-dental', year: 2023, current: false }];
    const past = { ...PAGE, budget: { ...PAGE.budget, budget_id: 'b-fsa001-2023-dental', year: 2023 } };
    renderPage(makeApi({
      fetchMyBudgets: vi.fn(() => Promise.resolve(budgets)),
      fetchProductsPage: vi.fn(() => Promise.resolve(past)),
    }), '?user_id=u00122344&account_id=FSA001&budget_id=b-fsa001-2023-dental');
    const list = await screen.findByRole('region', { name: 'Eligible products' });
    expect(within(list).getByTestId('photo-p-night-guard')).toBeInTheDocument();
    expect(within(list).getAllByRole('link', { name: /on FSA Store/ })).toHaveLength(2);
  });
});
