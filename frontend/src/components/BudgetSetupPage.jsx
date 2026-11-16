import { ROUTES, buildHref } from '../routes';
import Sidebar from './Sidebar';

// Placeholder for the Budget setup page (Nathan's slice, Checkpoint 1 Screen 2).
// It shows that the dashboard handoff works: the account and plan year arrive in the URL.
// When the real page is built, replace this component in App.jsx; the URL stays the same.
export default function BudgetSetupPage({ search = '' }) {
  const params = new URLSearchParams(search);
  const accountId = params.get('account_id');
  const year = params.get('year');
  return (
    <div className="app">
      <Sidebar active="budget-setup" search={search} />
      <main className="dashboard">
        <header className="dashboard__header">
          <div>
            <h1>Budget setup</h1>
            <p className="muted">Set a category budget and its alert threshold</p>
          </div>
        </header>
        <section className="panel" aria-label="Budget setup">
          <p><strong>This page is not built yet.</strong> It belongs to the budget slice and will open here.</p>
          {accountId ? (
            <p data-testid="handoff">
              Opened from the dashboard for account <strong>{accountId}</strong>
              {year ? <> · plan year <strong>{year}</strong></> : null}.
            </p>
          ) : (
            <p className="muted">No account was passed from the dashboard.</p>
          )}
          <a className="setup-budget" href={buildHref(ROUTES.dashboard, {}, search)}>← Back to dashboard</a>
        </section>
      </main>
    </div>
  );
}
