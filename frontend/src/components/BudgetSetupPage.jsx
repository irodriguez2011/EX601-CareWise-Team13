import { useCallback, useEffect, useRef, useState } from 'react';
import { createBudget, deleteBudget, fetchBudgetSetup, updateBudget } from '../api/budgetApi';
import { fetchAccounts } from '../api/dashboardApi';
import { budgetSetupHref, dashboardHref, productsHref, replaceUrl } from '../routes';
import { serverFieldErrors, validateBudgetForm } from '../utils/budgetValidation';
import { friendlyMessage } from '../utils/errorLog';
import { colorFor, formatLeft, formatMoney, overBudgetText, percentOf } from '../utils/format';
import AccountSelector from './AccountSelector';
import Sidebar from './Sidebar';

const DEFAULT_API = { fetchAccounts, fetchBudgetSetup, createBudget, updateBudget, deleteBudget };

// Budget setup (Screen 2, budget slice): create a category budget for a plan year, or
// change one's amount and alert threshold. Opened from the dashboard with
// ?user_id=&account_id=&year= (plus &budget_id= from a budget's "Edit" link, which opens
// that budget for editing), or from the sidebar (then the first account is used).
// Every rule and every number (spent, remaining, threshold amount) comes from the backend.
export default function BudgetSetupPage({
  userId, asOf, search = '', api = DEFAULT_API, navigate = replaceUrl,
}) {
  const params = new URLSearchParams(search);
  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState(params.get('account_id'));
  const [year, setYear] = useState(params.get('year') ? Number(params.get('year')) : null);
  const [setup, setSetup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState(null);   // the budget being changed, or null
  const [savedMessage, setSavedMessage] = useState(null);
  const pendingEditId = useRef(params.get('budget_id'));  // applied once, on first load

  useEffect(() => {
    let cancelled = false;
    api.fetchAccounts(userId)
      .then((list) => {
        if (cancelled) return;
        setAccounts(list);
        setAccountId((prev) => prev ?? list[0]?.account_id ?? null);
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
    api.fetchBudgetSetup({ userId, accountId, year, asOf })
      .then((d) => {
        if (cancelled) return;
        setSetup(d);
        if (pendingEditId.current) {
          const wanted = d.budgets.find((b) => b.budget_id === pendingEditId.current);
          if (wanted && d.plan_year.editable !== false) setEditing(wanted);   // history: read-only
          pendingEditId.current = null;
        }
      })
      .catch((e) => { if (!cancelled) setError(e); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [api, userId, accountId, year, asOf, attempt, reload]);

  const selectAccount = useCallback((id) => {
    pendingEditId.current = null;
    setAccountId(id);
    setYear(null);
    setSetup(null);
    setEditing(null);
    setSavedMessage(null);
    navigate(budgetSetupHref({ userId, accountId: id }, search));   // a reload keeps this account
  }, [navigate, search, userId]);

  const selectYear = useCallback((value) => {
    setYear(Number(value));
    setEditing(null);
    setSavedMessage(null);
  }, []);

  const save = useCallback(async (values) => {
    const saved = editing
      ? await api.updateBudget({ userId, budgetId: editing.budget_id,
        amount: values.amount, threshold: values.threshold, asOf })
      : await api.createBudget({ userId, accountId, year: setup.plan_year.year,
        categoryId: values.categoryId, amount: values.amount, threshold: values.threshold,
        startDate: values.startDate, endDate: values.endDate, asOf });
    setSavedMessage(`${editing ? 'Updated' : 'Saved'} the ${saved.category} budget: `
      + `${formatMoney(saved.amount)}, alert at ${saved.alert_threshold}%.`);
    setEditing(null);
    setReload((n) => n + 1);
  }, [api, userId, accountId, setup, editing, asOf]);

  const remove = useCallback(async (budget) => {
    await api.deleteBudget({ userId, budgetId: budget.budget_id, asOf });
    setSavedMessage(`Removed the ${budget.category} budget. Its spending now shows as "Not budgeted".`);
    setEditing(null);
    setReload((n) => n + 1);
  }, [api, userId, asOf]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const locked = setup?.plan_year.editable === false;   // a history year: read-only
  const backHref = dashboardHref({ accountId }, search);

  return (
    <div className="app">
      <Sidebar active="budget-setup" search={search} accountId={accountId} />
      <main className="dashboard">
        <header className="dashboard__header">
          <div>
            <h1>Budget setup</h1>
            <p className="muted">Set a category budget and its alert threshold</p>
          </div>
          <div className="setup__pickers">
            {setup && (
              <label className="account-select">
                <span>Plan year</span>
                <select value={setup.plan_year.year} onChange={(e) => selectYear(e.target.value)}>
                  {setup.plan_years.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </label>
            )}
            <AccountSelector accounts={accounts} selectedId={accountId} onSelect={selectAccount} />
          </div>
        </header>

        {error && (
          <div className="error" role="status">
            <span>{friendlyMessage(error)}</span>
            <button type="button" onClick={retry}>Retry</button>
          </div>
        )}
        {loading && !error && <p className="loading" role="status">Loading…</p>}
        {savedMessage && !error && <p className="saved" role="status">{savedMessage}</p>}

        {setup && !error && (
          <div className="panels">
            <BudgetTable setup={setup} editingId={editing?.budget_id} locked={locked}
              categoryHref={locked ? null   // Products plans the current year only
                : (b) => productsHref({ userId, accountId, budgetId: b.budget_id }, search)}
              onEdit={(b) => { setEditing(b); setSavedMessage(null); }} />
            <BudgetForm key={`${setup.plan_year.plan_year_id}-${editing?.budget_id ?? 'new'}-${reload}`}
              setup={setup} editing={locked ? null : editing} locked={locked} onSave={save} onRemove={remove}
              onCancel={() => setEditing(null)} />
          </div>
        )}

        <a className="setup-budget setup__back" href={backHref}>← Back to dashboard</a>
      </main>
    </div>
  );
}

function BudgetTable({ setup, editingId, locked, categoryHref, onEdit }) {
  const { budgets, plan_year: planYear } = setup;
  return (
    <section className="panel" aria-label="Budgets for this plan year">
      <h2 className="panel__title">
        Budgets <span className="muted">{planYear.year} · {planYear.start_date} to {planYear.end_date}</span>
      </h2>
      {locked && budgets.length > 0 && (
        <p className="setup__locked" role="note">
          🔒 {planYear.year} is a history year. Its budgets can&apos;t be added, edited or removed.
        </p>
      )}
      {budgets.length === 0 ? (
        <p className="empty">No category budgets for this plan year yet.</p>
      ) : (
        <ul className="budgets">
          {budgets.map((b) => (
            <li key={b.budget_id} data-testid={`setup-${b.budget_id}`}
              className={b.budget_id === editingId ? 'setup__row--editing' : undefined}>
              <div className="budgets__head">
                <span className="budgets__name">
                  <span className="swatch" style={{ background: colorFor(b.category) }} aria-hidden="true" />
                  {categoryHref && b.remaining > 0 ? (   // nothing to shop for at $0 left
                    <a className="budgets__name-link" href={categoryHref(b)}
                      title={`See eligible ${b.category.toLowerCase()} products`}>{b.category}</a>
                  ) : b.category}
                </span>
                <span className="budgets__nums">
                  {formatMoney(b.spent)} of {formatMoney(b.amount)} ·{' '}
                  <span className={b.exceeded ? 'budgets__left is-over' : 'budgets__left'}>
                    {formatLeft(b.remaining)} left
                  </span>
                </span>
              </div>
              <div className="track track--budget">
                <div className="fill" style={{ width: `${percentOf(b.spent, b.amount)}%`,
                  background: b.exceeded ? 'var(--danger)' : colorFor(b.category) }} />
                <span className="tick" style={{ left: `${percentOf(b.alert_threshold, 100)}%` }}
                  title={`Alert at ${b.alert_threshold}%`} />
              </div>
              <div className="setup__row-foot">
                <span className="muted">
                  Alert at {b.alert_threshold}% ({formatMoney(b.threshold_amount)})
                  {b.exceeded && <strong className="budgets__alert"> · {overBudgetText(b).replace('⚠ ', '')}</strong>}
                  {!b.exceeded && b.threshold_reached
                    && <strong className="budgets__alert"> · Threshold reached</strong>}
                </span>
                <button type="button" className="setup__edit" onClick={() => onEdit(b)}
                  disabled={locked}
                  title={locked ? "History year budgets can't be edited" : undefined}
                  aria-label={`Edit ${b.category} budget`}>Edit</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BudgetForm({ setup, editing, locked, onSave, onRemove, onCancel }) {
  const { plan_year: planYear } = setup;
  const used = new Set(setup.budgets.map((b) => b.category_id));
  const open = setup.categories.filter((c) => !used.has(c.category_id));
  const [chosenId, setCategoryId] = useState(open[0]?.category_id ?? '');
  // Never send a category that already has a budget (e.g. the one just created).
  const categoryId = open.some((c) => c.category_id === chosenId) ? chosenId : open[0]?.category_id ?? '';
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [threshold, setThreshold] = useState(editing ? String(editing.alert_threshold) : '75');
  const [startDate, setStartDate] = useState(planYear.start_date);
  const [endDate, setEndDate] = useState(planYear.end_date);
  const [errors, setErrors] = useState({});       // field -> message (amount, threshold, dates, form)
  const [saving, setSaving] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const formRef = useRef(null);

  if (locked) {
    return (
      <section className="panel" aria-label="New budget">
        <h2 className="panel__title">New budget</h2>
        <p className="setup__locked" role="note">
          🔒 The {planYear.year} plan year has ended, so no new budgets can be added to it.
          Switch to the current plan year to set one up.
        </p>
      </section>
    );
  }

  if (!editing && open.length === 0) {
    return (
      <section className="panel" aria-label="New budget">
        <h2 className="panel__title">New budget</h2>
        <p className="empty">Every category already has a budget for {planYear.year}. Use Edit to change one.</p>
      </section>
    );
  }

  // Typing in a field clears that field's message (and a leftover form-level one).
  const change = (field, setter) => (event) => {
    setter(event.target.value);
    setErrors((current) => {
      if (!current[field] && !current.form) return current;
      const { [field]: _field, form: _form, ...rest } = current;
      return rest;
    });
  };

  const showErrors = (found) => {
    setErrors(found);
    // Move focus to the first field with a problem so it is seen (and read out).
    const first = ['amount', 'threshold', 'dates'].find((f) => found[f]);
    if (first) formRef.current?.querySelector(`[data-field="${first}"]`)?.focus();
  };

  const submit = async (event) => {
    event.preventDefault();
    const found = validateBudgetForm({ amount, threshold, startDate, endDate, planYear, isNew: !editing });
    if (Object.keys(found).length) {
      showErrors(found);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSave({ categoryId, amount: amount.trim(), threshold: threshold.trim(), startDate, endDate });
    } catch (e) {
      showErrors(e.status === 422 ? serverFieldErrors(e.message) : { form: friendlyMessage(e) });
      setSaving(false);
    }
  };

  const confirmRemove = async () => {
    setSaving(true);
    setErrors({});
    try {
      await onRemove(editing);
    } catch (e) {
      setErrors(e.status === 422 ? serverFieldErrors(e.message) : { form: friendlyMessage(e) });
      setConfirmingRemove(false);
      setSaving(false);
    }
  };

  const fieldProps = (field) => ({
    'data-field': field,
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `budget-${field}-error` : undefined,
    className: errors[field] ? 'is-invalid' : undefined,
  });
  const fieldError = (field) => errors[field] && (
    <span className="setup__field-error" id={`budget-${field}-error`}>{errors[field]}</span>
  );

  return (
    <section className="panel" aria-label={editing ? `Edit ${editing.category} budget` : 'New budget'}>
      <h2 className="panel__title">{editing ? `Edit ${editing.category} budget` : 'New budget'}</h2>
      <form className="setup__form" onSubmit={submit} noValidate ref={formRef}>
        {!editing && (
          <label>
            <span>Category</span>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {open.map((c) => <option key={c.category_id} value={c.category_id}>{c.category_name}</option>)}
            </select>
          </label>
        )}
        <div className="setup__field">
          <label>
            <span>Budget amount ($)</span>
            <input type="number" inputMode="decimal" min="0.01" step="0.01" required
              value={amount} onChange={change('amount', setAmount)} {...fieldProps('amount')} />
          </label>
          {fieldError('amount')}
        </div>
        <div className="setup__field">
          <label>
            <span>Alert threshold (%)</span>
            <input type="number" inputMode="numeric" min="1" max="100" step="1" required
              value={threshold} onChange={change('threshold', setThreshold)} {...fieldProps('threshold')} />
          </label>
          {fieldError('threshold') || (
            <small className="muted">Whole percent: 75 alerts you when 75% of the budget is spent.</small>
          )}
        </div>
        {!editing && (
          <div className="setup__dates-group">
            <div className="setup__dates">
              <label>
                <span>Start</span>
                <input type="date" min={planYear.start_date} max={planYear.end_date}
                  value={startDate} onChange={change('dates', setStartDate)} {...fieldProps('dates')} />
              </label>
              <label>
                <span>End</span>
                <input type="date" min={planYear.start_date} max={planYear.end_date}
                  value={endDate} onChange={change('dates', setEndDate)}
                  aria-invalid={errors.dates ? true : undefined}
                  aria-describedby={errors.dates ? 'budget-dates-error' : undefined}
                  className={errors.dates ? 'is-invalid' : undefined} />
              </label>
            </div>
            {fieldError('dates')}
          </div>
        )}
        {errors.form && <p className="setup__error" role="alert">{errors.form}</p>}
        {confirmingRemove ? (
          <div className="setup__confirm" role="group" aria-label={`Remove the ${editing.category} budget?`}>
            <p>
              Remove the {editing.category} budget for {planYear.year}? Its spending stays on the
              dashboard as &quot;Not budgeted&quot;.
            </p>
            <div className="setup__actions">
              <button type="button" className="setup__remove setup__remove--confirm"
                onClick={confirmRemove} disabled={saving}>
                {saving ? 'Removing…' : 'Yes, remove'}
              </button>
              <button type="button" className="setup__cancel" onClick={() => setConfirmingRemove(false)}
                disabled={saving}>Keep budget</button>
            </div>
          </div>
        ) : (
          <div className="setup__actions">
            <button type="submit" className="setup__save" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create budget'}
            </button>
            {editing && <button type="button" className="setup__cancel" onClick={onCancel}>Cancel</button>}
            {editing && onRemove && (
              <button type="button" className="setup__remove" onClick={() => setConfirmingRemove(true)}>
                Remove budget
              </button>
            )}
          </div>
        )}
      </form>
    </section>
  );
}
