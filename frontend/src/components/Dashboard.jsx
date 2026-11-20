import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAccounts, fetchDashboard } from '../api/dashboardApi';
import { budgetSetupHref, dashboardHref, productsHref, replaceUrl } from '../routes';
import { buildAlerts } from '../utils/alerts';
import { formatRange, todayIso } from '../utils/dates';
import { friendlyMessage } from '../utils/errorLog';
import { rememberUser } from '../utils/session';
import usePersistentState from '../utils/usePersistentState';
import AccountSelector from './AccountSelector';
import AlertList from './AlertList';
import BudgetList from './BudgetList';
import DeadlineNotice from './DeadlineNotice';
import DeadlineRail from './DeadlineRail';
import Icon from './Icon';
import OverLimitNotice from './OverLimitNotice';
import PlanYearSelect from './PlanYearSelect';
import Popover from './Popover';
import Sidebar from './Sidebar';
import SpendingPanel from './SpendingPanel';
import TopBar from './TopBar';

const DEFAULT_API = { fetchAccounts, fetchDashboard };

// "Today" on the spending chart: as_of (test date) or the real date. A plan year that has
// ended is drawn in full, without the Today line.
function chartToday(asOf, planYear) {
  const now = todayIso(asOf);
  const end = `${planYear}-12-31`;
  return now > end ? { today: end, showToday: false } : { today: now, showToday: true };
}

// Dashboard (view, Screen 1): everything for the slice is on this one page (lim_a1_v3 rule).
// Owns selectedYear and balanceType; every number comes from the backend.
export default function Dashboard({
  userId, asOf, search = '', api = DEFAULT_API, navigate = replaceUrl,
}) {
  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState(null);
  // ?account_id= (e.g. back from Budget setup) picks the account, once the user's account
  // list confirms it is theirs; otherwise the first account is used.
  const requestedAccountId = useRef(new URLSearchParams(search).get('account_id'));
  const [year, setYear] = useState(null);
  const [balanceType, setBalanceType] = useState('spent');
  const [data, setData] = useState(null);
  const [currentYear, setCurrentYear] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  // Deadline panel: open/closed and its width are kept for next time.
  const [railOpen, setRailOpen] = usePersistentState('carewise-deadline-open', true);
  const [railWidth, setRailWidth] = usePersistentState('carewise-deadline-width', 320);
  const railToggle = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.fetchAccounts(userId)
      .then((list) => {
        if (cancelled) return;
        setAccounts(list);
        const has = (id) => list.some((a) => a.account_id === id);
        const requested = requestedAccountId.current;
        requestedAccountId.current = null;
        setAccountId((prev) => {
          if (has(prev)) return prev;
          if (has(requested)) return requested;
          return list[0]?.account_id ?? null;
        });
        if (!list.length) setLoading(false);
      })
      .catch((e) => { if (!cancelled) { setError(e); setLoading(false); } });
    return () => { cancelled = true; };
  }, [api, userId, attempt]);

  useEffect(() => {
    if (!accountId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.fetchDashboard({ userId, accountId, year, balanceType, asOf })
      .then((d) => {
        if (cancelled) return;
        setData(d);
        rememberUser(d.user);                     // the sidebar shows the name on every page
        if (year === null) setCurrentYear(d.plan_year);
      })
      .catch((e) => { if (!cancelled) setError(e); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [api, userId, accountId, year, balanceType, asOf, attempt]);

  const selectAccount = useCallback((id) => {
    setAccountId(id);
    setYear(null);
    setCurrentYear(null);
    setData(null);
    navigate(dashboardHref({ accountId: id }, search));   // a reload keeps this account
  }, [navigate, search]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const shown = data && !error ? data : null;
  const isCurrentYear = shown?.plan_year != null && shown.plan_year === currentYear;
  const setupHref = shown ? budgetSetupHref({ userId, accountId, year: shown.plan_year }, search) : null;
  const toProducts = (b) => productsHref({ userId, accountId, budgetId: b.budget_id }, search);
  const alerts = buildAlerts(shown);
  const railShown = Boolean(railOpen && shown?.balance && shown.plan_dates);

  return (
    <div className="app">
      <Sidebar active="dashboard" search={search} accountId={accountId} userId={userId} />
      <div className="app__body">
      <TopBar icon="dashboard" title="Dashboard">
        <button type="button" ref={railToggle} className="cw-iconbtn" aria-pressed={railOpen}
          aria-label="Deadline panel" title={railOpen ? 'Hide deadline panel' : 'Show deadline panel'}
          onClick={() => setRailOpen((o) => !o)}>
          <Icon name="deadline" />
        </button>
        <Popover icon="bell" title="Alerts" dot={alerts.length > 0}
          label={alerts.length ? `Alerts: ${alerts.length}` : 'Alerts: none'}>
          <AlertList alerts={alerts} empty="No alerts. Every budget is under its alert threshold." />
        </Popover>
      </TopBar>
      <div className="page">
        <main className="dashboard">
          <header className="dashboard__header">
            <div className="dashboard__heading">
              {/* The page title greets the person by first name (just "Welcome back!" until known) */}
              {data?.user?.name ? (
                <h1 data-testid="welcome">Welcome back, {data.user.name.split(' ')[0]}!</h1>
              ) : (
                <h1>Welcome back!</h1>
              )}
              <p className="muted">
                FSA balance and category budgets
                {shown?.plan_dates && (
                  <span className="dashboard__dates" data-testid="plan-dates">
                    {' · '}{formatRange(shown.plan_dates.start, shown.plan_dates.end)}
                  </span>
                )}
              </p>
              <div className="dashboard__pickers">
                <AccountSelector accounts={accounts} selectedId={accountId} onSelect={selectAccount} />
                {shown && (
                  <PlanYearSelect currentYear={currentYear}
                    historyYears={(shown.history ?? []).map((h) => h.year)}
                    selectedYear={year ?? shown.plan_year} onSelect={setYear} />
                )}
              </div>
            </div>
            <div className="dashboard__actions">
              {setupHref && (
                <>
                  {isCurrentYear ? (
                    <>
                      <a className="cw-btn" href={setupHref}><Icon name="pencil" />Edit budgets</a>
                      <a className="cw-btn cw-btn--primary" href={setupHref}><Icon name="plus" />New budget</a>
                    </>
                  ) : (   // history years are read-only
                    <a className="cw-btn" href={setupHref}><Icon name="budget" />View budgets</a>
                  )}
                </>
              )}
            </div>
          </header>

          {/* FR-03 / FR-04: the notice sits above the dashboard content. While the Deadline
              panel is beside the content it says the same thing, so on wide screens the
              banner steps aside; a grace-period notice (about an older year) always shows. */}
          <div className="deadline-slot" data-testid="deadline-slot"
            data-rail-open={railShown && !shown.grace_balance ? 'true' : 'false'}>
            <DeadlineNotice message={error ? null : data?.deadline_notice} />
          </div>
          {/* Gap G1: spending above the plan-year total, right below the deadline notice */}
          <OverLimitNotice messages={error ? null : data?.over_limit_notices} />

          {error && (
            <div className="error" role="status">
              <span>{friendlyMessage(error)}</span>
              <button type="button" onClick={retry}>Retry</button>
            </div>
          )}
          {loading && !error && <p className="loading" role="status">Loading…</p>}

          {shown && (shown.balance ? (
            // Spending card and Category budgets side by side (stacked when the page is narrow)
            <div className="panels dashboard-panels">
              <SpendingPanel balance={shown.balance} budgets={shown.budgets}
                transactions={shown.transactions} planYear={shown.plan_year}
                balanceType={balanceType} onChangeType={setBalanceType}
                {...chartToday(asOf, shown.plan_year)} />
              <BudgetList budgets={shown.budgets} planYear={shown.plan_year}
                balance={shown.balance} transactions={shown.transactions}
                balanceType={balanceType} onChangeType={setBalanceType}
                setupHref={setupHref}
                editHref={isCurrentYear   // history years are read-only
                  ? (b) => budgetSetupHref(
                    { userId, accountId, year: shown.plan_year, budgetId: b.budget_id }, search)
                  : null}
                productsHref={balanceType === 'remaining' && isCurrentYear ? toProducts : null}
                categoryHref={balanceType === 'remaining' && isCurrentYear ? toProducts : null} />
            </div>
          ) : (
            <p className="empty" role="status">No plan year is active for this account.</p>
          ))}
        </main>
        {shown && railOpen && (
          <DeadlineRail data={shown} isCurrentYear={isCurrentYear} today={todayIso(asOf)}
            alerts={alerts} productsHref={toProducts} setupHref={isCurrentYear ? setupHref : null}
            width={railWidth} onResize={setRailWidth}
            onClose={() => { setRailOpen(false); railToggle.current?.focus(); }} />
        )}
      </div>
      </div>
    </div>
  );
}
