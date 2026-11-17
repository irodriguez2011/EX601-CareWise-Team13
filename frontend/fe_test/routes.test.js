import { ROUTES, budgetSetupHref, buildHref, dashboardHref, productsHref } from '../src/routes';

describe('routes', () => {
  it('budget setup link carries user, account and plan year (Checkpoint 1 show_setup_options)', () => {
    expect(budgetSetupHref({ userId: 'u00563201', accountId: 'FSA007', year: 2027 }))
      .toBe('/budget-setup?user_id=u00563201&account_id=FSA007&year=2027');
  });

  it('keeps as_of from the current page and leaves out empty values', () => {
    expect(budgetSetupHref({ userId: 'u1', accountId: 'FSA009', year: null }, '?as_of=2027-01-10&foo=1'))
      .toBe('/budget-setup?as_of=2027-01-10&user_id=u1&account_id=FSA009');
  });

  it("a budget's Edit link also names the budget to open (FR-07)", () => {
    expect(budgetSetupHref({ userId: 'u1', accountId: 'FSA001', year: 2026, budgetId: 'b-fsa001-dental' }))
      .toBe('/budget-setup?user_id=u1&account_id=FSA001&year=2026&budget_id=b-fsa001-dental');
  });

  it('back to the dashboard keeps the test user, the date and the account', () => {
    expect(dashboardHref({ accountId: 'FSA002' }, '?user_id=u1&as_of=2026-10-16&budget_id=b-x'))
      .toBe('/?user_id=u1&as_of=2026-10-16&account_id=FSA002');
  });

  it('buildHref with nothing to carry is just the path', () => {
    expect(buildHref(ROUTES.dashboard)).toBe('/');
  });

  it('Eligible Products opens the Products page for that budget, keeping as_of', () => {
    expect(productsHref({ userId: 'u1', accountId: 'FSA001', budgetId: 'b-fsa001-dental' }, '?as_of=2026-10-16'))
      .toBe('/products?as_of=2026-10-16&user_id=u1&account_id=FSA001&budget_id=b-fsa001-dental');
  });
});
