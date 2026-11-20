import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAccounts, fetchDashboard } from '../api/dashboardApi';
import { budgetSetupHref, dashboardHref, productsHref, replaceUrl } from '../routes';
import { friendlyMessage } from '../utils/errorLog';
import AccountSelector from './AccountSelector';
import BalanceBars from './BalanceBars';
import BudgetList from './BudgetList';
import CategoryDonut from './CategoryDonut';
import DeadlineNotice from './DeadlineNotice';
import OverLimitNotice from './OverLimitNotice';
import Sidebar from './Sidebar';
import YearSelector from './YearSelector';

const DEFAULT_API = { fetchAccounts, fetchDashboard };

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

  return (
    <div className="app">
      <Sidebar active="dashboard" search={search} accountId={accountId} />
      <main className="dashboard">
        <header className="dashboard__header">
          <div>
            <h1>Dashboard</h1>
            <p className="muted">FSA balance and category budgets</p>
            {data?.user?.name && (
              <p className="dashboard__welcome" data-testid="welcome">
                Welcome back, {data.user.name.split(' ')[0]}!
              </p>
            )}
          </div>
          <AccountSelector accounts={accounts} selectedId={accountId} onSelect={selectAccount} />
        </header>

        {/* FR-03 / FR-04: the notice sits above the dashboard content */}
        <DeadlineNotice message={error ? null : data?.deadline_notice} />
        {/* Gap G1: spending above the plan-year total, right below the deadline notice */}
        <OverLimitNotice messages={error ? null : data?.over_limit_notices} />

        {error && (
          <div className="error" role="status">
            <span>{friendlyMessage(error)}</span>
            <button type="button" onClick={retry}>Retry</button>
          </div>
        )}
        {loading && !error && <p className="loading" role="status">Loading…</p>}

        {data && !error && (
          <>
            <BalanceBars balance={data.balance}
              showingSpent={balanceType === 'spent'} onShowSpent={() => setBalanceType('spent')} />
            {data.balance && (
              <div className="panels">
                <CategoryDonut budgets={data.budgets} balance={data.balance}
                  balanceType={balanceType} onChangeType={setBalanceType} />
                <BudgetList budgets={data.budgets} planYear={data.plan_year}
                  balanceType={balanceType} onChangeType={setBalanceType}
                  setupHref={budgetSetupHref({ userId, accountId, year: data.plan_year }, search)}
                  editHref={data.plan_year === currentYear   // history years are read-only
                    ? (b) => budgetSetupHref(
                      { userId, accountId, year: data.plan_year, budgetId: b.budget_id }, search)
                    : null}
                  productsHref={balanceType === 'remaining' && data.plan_year === currentYear
                    ? (b) => productsHref({ userId, accountId, budgetId: b.budget_id }, search)
                    : null}
                  categoryHref={balanceType === 'remaining' && data.plan_year === currentYear
                    ? (b) => productsHref({ userId, accountId, budgetId: b.budget_id }, search)
                    : null} />
              </div>
            )}
            <YearSelector currentYear={currentYear}
              historyYears={(data.history ?? []).map((h) => h.year)}
              selectedYear={year ?? data.plan_year} onSelect={setYear} />
          </>
        )}
      </main>
    </div>
  );
}
