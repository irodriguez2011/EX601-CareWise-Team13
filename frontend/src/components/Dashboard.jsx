import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchAccounts, fetchDashboard } from '../api/dashboardApi';
import AccountSelector from './AccountSelector';
import BalanceCard from './BalanceCard';
import BalanceTypeSelector from './BalanceTypeSelector';
import BudgetList from './BudgetList';
import DeadlineNotice from './DeadlineNotice';
import HistoryTable from './HistoryTable';
import YearSelector from './YearSelector';

// Dashboard (view): everything for the slice is on this one page (lim_a1_v3 rule).
// Owns selectedYear and balanceType; delegates every number to the backend.
export default function Dashboard({ userId, asOf, api = { fetchAccounts, fetchDashboard } }) {
  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState(null);
  const [year, setYear] = useState(null);
  const [balanceType, setBalanceType] = useState('remaining');
  const [data, setData] = useState(null);
  const [currentYear, setCurrentYear] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.fetchAccounts(userId)
      .then((list) => {
        if (cancelled) return;
        setAccounts(list);
        setAccountId(list.length ? list[0].account_id : null);
        if (!list.length) setLoading(false);
      })
      .catch((e) => {
        if (!cancelled) { setError(e.message); setLoading(false); }
      });
    return () => { cancelled = true; };
  }, [api, userId]);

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
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [api, userId, accountId, year, balanceType, asOf]);

  const selectAccount = useCallback((id) => {
    setAccountId(id);
    setYear(null);
    setCurrentYear(null);
  }, []);

  // Current plan year + up to 3 history years; no custom date range (ADR-001).
  const years = useMemo(() => {
    const list = [];
    if (currentYear !== null) list.push(currentYear);
    (data?.history ?? []).slice(0, 3).forEach((h) => {
      if (!list.includes(h.year)) list.push(h.year);
    });
    return list;
  }, [currentYear, data]);

  return (
    <main className="dashboard">
      <header className="dashboard__header">
        <h1>CareWise FSA Dashboard</h1>
      </header>

      {/* FR-03 / FR-04: notice sits above the dashboard content */}
      <DeadlineNotice message={data?.deadline_notice} />

      <div className="controls">
        <AccountSelector accounts={accounts} selectedId={accountId} onSelect={selectAccount} />
        <YearSelector years={years} selectedYear={year ?? data?.plan_year} onSelect={setYear} />
        <BalanceTypeSelector value={balanceType} onChange={setBalanceType} />
      </div>

      {error && <p className="error" role="status">Could not load dashboard: {error}</p>}
      {loading && <p className="loading" role="status">Loading…</p>}

      {data && !error && (
        <div className="grid">
          <BalanceCard
            title="FSA balance"
            planYear={data.plan_year}
            balance={data.balance}
            balanceType={data.balance_type ?? balanceType}
          />
          {data.grace_balance && (
            <BalanceCard
              title="Grace period balance"
              planYear={data.grace_balance.plan_year}
              balance={data.grace_balance}
              balanceType="remaining"
            />
          )}
          <HistoryTable history={data.history} />
          <BudgetList budgets={data.budgets} />
        </div>
      )}
    </main>
  );
}
