import { useCallback, useEffect, useState } from 'react';
import {
  addPlannedPurchase, changePlannedQuantity, fetchMyBudgets, fetchProductsPage, removePlannedPurchase,
} from '../../api/productsApi';
import { ROUTES, buildHref, dashboardHref, replaceUrl } from '../../routes';
import { friendlyMessage } from '../../utils/errorLog';
import Sidebar from '../Sidebar';
import TopBar from '../TopBar';
import YearSelector from '../YearSelector';
import { MAX_QUANTITY } from './QuantityStepper';
import BudgetPicker from './BudgetPicker';
import BudgetSummary from './BudgetSummary';
import PlanPanel from './PlanPanel';
import ProductCard from './ProductCard';
import './products.css';

const DEFAULT_API = {
  fetchMyBudgets, fetchProductsPage, addPlannedPurchase, changePlannedQuantity, removePlannedPurchase,
};

/** Page-specific wording; network and other errors use the shared friendly text.
 * `planRow`: the error came from changing or removing a planned product, where a 404 means
 * that product is no longer in the plan (not that the budget is missing). */
export function productsMessage(error, { planRow = false } = {}) {
  switch (error?.status) {
    case 400: return error.message;                          // the domain rule's own words
    case 403: return "You don't have access to this budget.";
    case 404: return planRow
      ? 'This product is no longer in your plan. The plan has been refreshed.'
      : 'This budget was not found.';
    default: return friendlyMessage(error);
  }
}

// Products (Screen 3: FR-11, FR-14, FR-15, FR-16; ADR-0003). Every view is for one budget.
// Like a shopping cart: product cards add; the Planned purchases panel is the one place the
// plan is changed (each row's quantity box, and its × to remove).
// - Opened with ?account_id=…&budget_id=… (e.g. from a budget link): shows that budget.
// - Opened from the menu (no budget in the URL): shows the first budget of the account in
//   the URL (the one the previous page had selected), else the user's first budget.
// The budget picker switches between the user's budgets. The "Past years" row (same as the
// dashboard: current year + up to 3 earlier ones) switches the plan year; earlier years are
// view-only. Every number comes from the backend.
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
  const [cardError, setCardError] = useState(null);   // { productId, error, planRow } of the last failed save
  const [pending, setPending] = useState({});          // quantity shown while its save runs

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
    setCardError(null);
    setPending({});
    setQuantities({});
    navigate(buildHref(ROUTES.products,
      { account_id: budget.account_id, budget_id: budget.budget_id }, search));
  }, [navigate, search]);

  const setQuantity = useCallback((productId, value) => {
    setQuantities((q) => ({ ...q, [productId]: Math.min(MAX_QUANTITY, Math.max(1, value)) }));
  }, []);

  // One save at a time per product: shows it as busy, keeps the page the backend returns,
  // and on failure puts the error on that card (add) or plan row (change, remove). The shown
  // quantity goes back by itself, because the plan in `data` did not change. A 404 on a plan
  // row means the product left the plan elsewhere, so the page is reloaded.
  // `quiet`: a quantity change shows no message; the new number is the feedback.
  const save = useCallback(async (productId, call, { planRow = false, quiet = false } = {}) => {
    setBusyId(productId);
    setCardError(null);
    setMessage(null);
    try {
      const updated = await call();
      setData(updated);
      setMessage(quiet ? null : updated.message ?? null);
      return true;
    } catch (e) {
      setCardError({ productId, error: e, planRow });
      if (planRow && e?.status === 404) {
        api.fetchProductsPage({ userId, accountId, budgetId }).then(setData).catch(() => {});
      }
      return false;
    } finally {
      setBusyId(null);
      setPending((p) => { const { [productId]: _, ...rest } = p; return rest; });
    }
  }, [api, userId, accountId, budgetId]);

  // asOf (the test-only "today") lets the backend tell whether the plan year has ended.
  const ids = asOf ? { userId, accountId, budgetId, asOf } : { userId, accountId, budgetId };

  // Adding a product already in the plan adds on top of it, quietly: the card's
  // "In your plan × n" and the plan row already show the new number.
  const add = useCallback(async (productId) => {
    const alreadyPlanned = (data?.planned_purchases ?? []).some((p) => p.product_id === productId);
    const quantity = quantities[productId] ?? 1;
    const ok = await save(productId, () => api.addPlannedPurchase({ ...ids, productId, quantity }),
      { quiet: alreadyPlanned });
    if (ok) setQuantities((q) => ({ ...q, [productId]: 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, save, userId, accountId, budgetId, asOf, quantities, data]);

  const changePlanned = useCallback((productId, quantity) => {
    if (quantity < 1) return;
    setPending((p) => ({ ...p, [productId]: quantity }));
    save(productId, () => api.changePlannedQuantity({ ...ids, productId, quantity }),
      { planRow: true, quiet: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, save, userId, accountId, budgetId, asOf]);

  const remove = useCallback((productId) => {
    save(productId, () => api.removePlannedPurchase({ ...ids, productId }), { planRow: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, save, userId, accountId, budgetId, asOf]);

  // Plan years: an entry with current === false is an earlier year (older lists had no flag).
  const isCurrent = (b) => b.current !== false;
  const chosen = budgets?.find((b) => b.budget_id === budgetId) ?? null;
  const currentYear = budgets?.find(isCurrent)?.year ?? null;
  const selectedYear = data?.budget.year ?? chosen?.year ?? currentYear;
  const historyYears = [...new Set((budgets ?? [])
    .filter((b) => !isCurrent(b) && (!accountId || b.account_id === accountId))
    .map((b) => b.year))].sort((a, b) => b - a);
  const yearBudgets = (budgets ?? []).filter((b) => b.year === selectedYear);
  const isPast = chosen ? !isCurrent(chosen) : false;

  const chooseYear = useCallback((year) => {
    if (year === selectedYear || !budgets) return;
    const inYear = budgets.filter((b) => b.year === year);
    const sameAccount = inYear.filter((b) => b.account_id === accountId);
    const next = sameAccount.find((b) => b.category_id === chosen?.category_id)
      ?? sameAccount[0] ?? inYear[0];
    if (next) chooseBudget(next);
  }, [budgets, selectedYear, accountId, chosen, chooseBudget]);

  const noBudgets = budgets !== null && budgets.length === 0 && !selected;
  const planned = Object.fromEntries((data?.planned_purchases ?? []).map((p) => [p.product_id, p.quantity]));

  return (
    <div className="app">
      <Sidebar active="products" search={search} accountId={selected?.accountId ?? null} userId={userId} />
      <div className="app__body">
      <TopBar icon="products" title="Products" />
      <main className="dashboard products">
        <header className="dashboard__header">
          <div className="dashboard__heading">
            {data && (
              <a className="page-back" href={dashboardHref({ accountId: data.account.account_id }, search)}>
                ← Back to dashboard
              </a>
            )}
            <h1 className="cw-sr">Products</h1>{/* the top bar already shows the page name */}
            <p className="muted">FSA-eligible products for the budget you choose</p>
          </div>
          <div className="products-header__controls">
            {budgets && budgets.length > 0 && (
              <YearSelector currentYear={currentYear} historyYears={historyYears}
                selectedYear={selectedYear} onSelect={chooseYear} />
            )}
            {budgets && budgets.length > 0 && (
              <BudgetPicker budgets={yearBudgets.length ? yearBudgets : budgets}
                selectedId={budgetId} onSelect={chooseBudget} />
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
            <div className="products-layout">
              <section className="products-list" aria-label="Eligible products">
                <h2 className="panel__title">
                  Eligible {data.budget.category_name.toLowerCase()} products
                  <span className="muted"> · {data.products.length}</span>
                </h2>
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
                        error={cardError?.productId === p.product_id && !cardError.planRow
                          ? productsMessage(cardError.error) : null}
                        readOnly={isPast}
                        onQuantityChange={(n) => setQuantity(p.product_id, n)}
                        onAdd={() => add(p.product_id)} />
                    ))}
                  </ul>
                )}
              </section>
              {/* The side column: the budget, then the plan for it */}
              <div className="products-side">
                <BudgetSummary budget={data.budget} />
                <PlanPanel budget={data.budget} purchases={data.planned_purchases} message={message}
                  pastYear={isPast} busyId={busyId} pending={pending}
                  rowError={cardError?.planRow ? {
                    productId: cardError.productId,
                    message: productsMessage(cardError.error, { planRow: true }),
                  } : null}
                  onChangeQuantity={changePlanned} onRemove={remove} />
              </div>
            </div>
          </>
        )}
      </main>
      </div>
    </div>
  );
}
