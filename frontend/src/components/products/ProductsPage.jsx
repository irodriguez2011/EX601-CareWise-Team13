import { useCallback, useEffect, useState } from 'react';
import { addPlannedPurchase, fetchMyBudgets, fetchProductsPage } from '../../api/productsApi';
import { ROUTES, buildHref, dashboardHref, replaceUrl } from '../../routes';
import { friendlyMessage } from '../../utils/errorLog';
import Sidebar from '../Sidebar';
import BudgetPicker from './BudgetPicker';
import BudgetSummary from './BudgetSummary';
import PlanPanel from './PlanPanel';
import ProductCard from './ProductCard';
import './products.css';

const DEFAULT_API = { fetchMyBudgets, fetchProductsPage, addPlannedPurchase };

/** Page-specific wording; network and other errors use the shared friendly text. */
export function productsMessage(error) {
  switch (error?.status) {
    case 400: return error.message;                          // the domain rule's own words
    case 403: return "You don't have access to this budget.";
    case 404: return 'This budget was not found.';
    default: return friendlyMessage(error);
  }
}

// Products (Screen 3, MVP: FR-11, FR-14, FR-15; ADR-0003). Every view is for one budget.
// - Opened with ?account_id=…&budget_id=… (e.g. from a budget link): shows that budget.
// - Opened from the menu (no budget in the URL): shows the first budget of the account in
//   the URL (the one the previous page had selected), else the user's first budget.
// The budget picker switches between the user's budgets. Every number comes from the backend.
export default function ProductsPage({
  userId, asOf, search = '', api = DEFAULT_API, navigate = replaceUrl,
}) {
  const params = new URLSearchParams(search);
  const [selected, setSelected] = useState(() => (
    params.get('account_id') && params.get('budget_id')
      ? { accountId: params.get('account_id'), budgetId: params.get('budget_id') }
      : null
  ));
  const [budgets, setBudgets] = useState(null);       // null = still loading the list
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState(null);
  const [addError, setAddError] = useState(null);

  // 1. The budgets this user can plan for (fills the picker).
  useEffect(() => {
    let cancelled = false;
    api.fetchMyBudgets({ userId, asOf })
      .then((list) => {
        if (cancelled) return;
        setBudgets(list);
        setSelected((current) => {
          if (current || list.length === 0) return current;
          const wantedAccount = new URLSearchParams(search).get('account_id');
          const first = list.find((b) => b.account_id === wantedAccount) ?? list[0];
          navigate(buildHref(ROUTES.products,
            { account_id: first.account_id, budget_id: first.budget_id }, search));
          return { accountId: first.account_id, budgetId: first.budget_id };
        });
        if (list.length === 0) setLoading(false);
      })
      .catch((e) => { if (!cancelled) { setError(e); setLoading(false); } });
    return () => { cancelled = true; };
    // search/navigate are read once when the list arrives; refetch only for a new user or date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, userId, asOf]);

  // 2. The page for the chosen budget.
  const accountId = selected?.accountId;
  const budgetId = selected?.budgetId;
  useEffect(() => {
    if (!accountId || !budgetId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.fetchProductsPage({ userId, accountId, budgetId })
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) { setData(null); setError(e); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [api, userId, accountId, budgetId]);

  const chooseBudget = useCallback((budget) => {
    setSelected({ accountId: budget.account_id, budgetId: budget.budget_id });
    setMessage(null);
    setAddError(null);
    setQuantities({});
    navigate(buildHref(ROUTES.products,
      { account_id: budget.account_id, budget_id: budget.budget_id }, search));
  }, [navigate, search]);

  const setQuantity = useCallback((productId, value) => {
    setQuantities((q) => ({ ...q, [productId]: Math.max(1, value) }));
  }, []);

  const add = useCallback(async (productId) => {
    const quantity = quantities[productId] ?? 1;
    setBusyId(productId);
    setAddError(null);
    setMessage(null);
    try {
      const updated = await api.addPlannedPurchase({ userId, accountId, budgetId, productId, quantity });
      setData(updated);
      setMessage(updated.message ?? null);
      setQuantities((q) => ({ ...q, [productId]: 1 }));
    } catch (e) {
      setAddError(e);
    } finally {
      setBusyId(null);
    }
  }, [api, userId, accountId, budgetId, quantities]);

  const noBudgets = budgets !== null && budgets.length === 0 && !selected;
  const planned = Object.fromEntries((data?.planned_purchases ?? []).map((p) => [p.product_id, p.quantity]));

  return (
    <div className="app">
      <Sidebar active="products" search={search} accountId={selected?.accountId ?? null} />
      <main className="dashboard products">
        <header className="dashboard__header">
          <div>
            <h1>Products</h1>
            <p className="muted">FSA-eligible products for the budget you choose</p>
          </div>
          <div className="products-header__controls">
            {budgets && budgets.length > 0 && (
              <BudgetPicker budgets={budgets} selectedId={budgetId} onSelect={chooseBudget} />
            )}
            {data && (
              <p className="products-account">
                <span>Account</span>
                <strong>FSA · {data.account.account_number}</strong>
              </p>
            )}
          </div>
        </header>

        {noBudgets && (
          <p className="empty" role="status">
            You don&apos;t have any budgets for this plan year yet. Set one up first, then plan
            purchases for it here.{' '}
            <a href={buildHref(ROUTES.budgetSetup, {}, search)}>Go to budget setup</a>
          </p>
        )}

        {error && <div className="error" role="alert"><span>{productsMessage(error)}</span></div>}
        {loading && !error && !noBudgets && <p className="loading" role="status">Loading…</p>}

        {data && !error && (
          <>
            <BudgetSummary budget={data.budget}
              backHref={dashboardHref({ accountId: data.account.account_id }, search)} />
            <div className="products-layout">
              <section className="panel" aria-label="Eligible products">
                <h2 className="panel__title">
                  Eligible {data.budget.category_name.toLowerCase()} products
                  <span className="muted"> · {data.products.length}</span>
                </h2>
                {addError && (
                  <div className="error" role="alert"><span>{productsMessage(addError)}</span></div>
                )}
                {data.products.length === 0 ? (
                  <p className="empty">No eligible products in this category yet.</p>
                ) : (
                  <ul className="products-grid">
                    {data.products.map((p) => (
                      <ProductCard key={p.product_id} product={p}
                        quantity={quantities[p.product_id] ?? 1}
                        plannedQuantity={planned[p.product_id] ?? 0}
                        leftAfterPlan={data.budget.left_after_plan}
                        busy={busyId === p.product_id}
                        onQuantityChange={(n) => setQuantity(p.product_id, n)}
                        onAdd={() => add(p.product_id)} />
                    ))}
                  </ul>
                )}
              </section>
              <PlanPanel budget={data.budget} purchases={data.planned_purchases} message={message} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
