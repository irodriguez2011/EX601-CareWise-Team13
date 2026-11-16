import { ROUTES, budgetSetupHref, buildHref } from '../src/routes';

describe('routes', () => {
  it('budget setup link carries user, account and plan year (Checkpoint 1 show_setup_options)', () => {
    expect(budgetSetupHref({ userId: 'u00563201', accountId: 'FSA007', year: 2027 }))
      .toBe('/budget-setup?user_id=u00563201&account_id=FSA007&year=2027');
  });

  it('keeps as_of from the current page and leaves out empty values', () => {
    expect(budgetSetupHref({ userId: 'u1', accountId: 'FSA009', year: null }, '?as_of=2027-01-10&foo=1'))
      .toBe('/budget-setup?as_of=2027-01-10&user_id=u1&account_id=FSA009');
  });

  it('buildHref with nothing to carry is just the path', () => {
    expect(buildHref(ROUTES.dashboard)).toBe('/');
  });
});
