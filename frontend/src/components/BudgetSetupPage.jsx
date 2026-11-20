import { useCallback, useEffect, useRef, useState } from 'react';
import { DistortionWave } from 'distortion-waves';
import { createBudget, deleteBudget, fetchBudgetSetup, updateBudget } from '../api/budgetApi';
import { fetchAccounts } from '../api/dashboardApi';
import { budgetSetupHref, dashboardHref, productsHref, replaceUrl } from '../routes';
import { serverFieldErrors, validateBudgetForm } from '../utils/budgetValidation';
import { friendlyMessage } from '../utils/errorLog';
import { formatRange } from '../utils/dates';
import { colorFor, formatLeft, formatMoney, iconFor, overBudgetText, percentOf } from '../utils/format';
import AccountSelector from './AccountSelector';
import Icon from './Icon';
import Sidebar from './Sidebar';
import TopBar from './TopBar';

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
  const [newCategoryId, setNewCategoryId] = useState(null);   // "+ Add budget" picks the category
  const [savedMessage, setSavedMessage] = useState(null);
  // A budget just created, updated or removed: the form card turns into a confirmation with a
  // wave (distortion-waves) from the button that did it: blue from "Create budget" and "Save
  // changes", red from
  // "Yes, remove". "Set up another" / "Done" sends it back.
  const [result, setResult] = useState(null);       // { kind, message, category }; kept while the wave runs back
  const [showResult, setShowResult] = useState(false);
  const createButton = useRef(null);
  const wave = useRef(null);
  const [removeSource, setRemoveSource] = useState(null);   // where "Yes, remove" was, in the card
  // After "Yes, remove" the form card stays exactly as it was (the confirm step) under the red
  // wave, instead of jumping to a blank "New budget" first. Done (or picking something else)
  // lets it reset.
  const [frozen, setFrozen] = useState(false);
  const formKey = useRef(null);
  // The form card keeps the tallest height it has had (at this width), so Edit, the remove
  // question, "Budget removed/created" and New budget all share one size and its buttons stay
  // put at the bottom instead of the card growing and shrinking between steps.
  const [cardHeight, setCardHeight] = useState(0);
  const cardWidth = useRef(0);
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
    setShowResult(false);
    setFrozen(false);
    navigate(budgetSetupHref({ userId, accountId: id }, search));   // a reload keeps this account
  }, [navigate, search, userId]);

  const selectYear = useCallback((value) => {
    setYear(Number(value));
    setEditing(null);
    setSavedMessage(null);
    setShowResult(false);
    setFrozen(false);
  }, []);

  const save = useCallback(async (values) => {
    const saved = editing
      ? await api.updateBudget({ userId, budgetId: editing.budget_id,
        amount: values.amount, threshold: values.threshold, asOf })
      : await api.createBudget({ userId, accountId, year: setup.plan_year.year,
        categoryId: values.categoryId, amount: values.amount, threshold: values.threshold,
        startDate: values.startDate, endDate: values.endDate, asOf });
    const message = `${editing ? 'Updated' : 'Saved'} the ${saved.category} budget: `
      + `${formatMoney(saved.amount)}, alert at ${saved.alert_threshold}%.`;
    setSavedMessage(null);
    setResult({ kind: editing ? 'updated' : 'created', message, category: saved.category });
    if (editing) setFrozen(true);   // the edit form stays under the wave until Done
    setShowResult(true);
    setReload((n) => n + 1);
  }, [api, userId, accountId, setup, editing, asOf]);

  const remove = useCallback(async (budget, buttonRect) => {
    await api.deleteBudget({ userId, budgetId: budget.budget_id, asOf });
    // The confirm button is gone once the form resets, so the wave starts from where it was.
    const card = wave.current?.element?.getBoundingClientRect();
    setRemoveSource(card && buttonRect && buttonRect.width > 0
      ? { x: buttonRect.left - card.left, y: buttonRect.top - card.top, w: buttonRect.width, h: buttonRect.height }
      : null);
    setSavedMessage(null);
    setResult({
      kind: 'removed', category: budget.category,
      message: `Removed the ${budget.category} budget. Its spending now shows as "Not budgeted".`,
    });
    setFrozen(true);   // keep the confirm step on screen while the wave runs
    setShowResult(true);
    setReload((n) => n + 1);
  }, [api, userId, asOf]);

  // Leaving the "Budget created/removed" card: a removed budget's form resets to New budget
  // at the same moment, so the wave runs back onto the fresh form.
  const closeResult = useCallback(() => {
    if (frozen) { setFrozen(false); setEditing(null); }
    setShowResult(false);
  }, [frozen]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const hasSetup = Boolean(setup);
  useEffect(() => {
    const el = wave.current?.element;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      const height = Math.ceil(entry.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight);
      if (width !== cardWidth.current) {   // new layout: drop the old height, measure afresh
        cardWidth.current = width;
        setCardHeight(0);
        requestAnimationFrame(() => requestAnimationFrame(() => setCardHeight(el.offsetHeight)));
        return;
      }
      setCardHeight((tallest) => Math.max(tallest, height));
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [hasSetup]);
  const locked = setup?.plan_year.editable === false;   // a history year: read-only
  const backHref = dashboardHref({ accountId }, search);
  const liveKey = setup
    ? `${setup.plan_year.plan_year_id}-${editing?.budget_id ?? `new-${newCategoryId ?? ''}`}-${reload}` : null;
  if (!frozen || formKey.current === null) formKey.current = liveKey;

  return (
    <div className="app">
      <Sidebar active="budget-setup" search={search} accountId={accountId} userId={userId} />
      <div className="app__body">
      <TopBar icon="budget" title="Budget setup" />
      <main className="dashboard">
        <header className="dashboard__header">
          <div className="dashboard__heading">
            <a className="page-back" href={backHref}>← Back to dashboard</a>
            <h1 className="cw-sr">Budget setup</h1>{/* the top bar already shows the page name */}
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
          <div className="panels setup-layout">
            <BudgetTable setup={setup} editingId={editing?.budget_id} locked={locked}
              categoryHref={locked ? null   // Products plans the current year only
                : (b) => productsHref({ userId, accountId, budgetId: b.budget_id }, search)}
              onEdit={(b) => { setFrozen(false); setEditing(b); setSavedMessage(null); setShowResult(false); }}
              onAdd={(categoryId) => {
                setFrozen(false); setEditing(null); setSavedMessage(null); setShowResult(false);
                setNewCategoryId(categoryId);
              }} />
            <div className="setup-form-card">
              <DistortionWave ref={wave} className="setup-wave" type="vertical"
                style={cardHeight ? { minHeight: cardHeight } : undefined}
                palette={result?.kind === 'removed' ? REMOVE_RED : 'ocean'}
                revealed={showResult}
                source={result?.kind === 'removed' ? removeSource : createButton}
                revealedContent={(   // mounted from the start so the wave has both views ready
                  <BudgetResult result={result ?? { kind: 'created', message: '', category: '' }}
                    backHref={backHref} onDone={closeResult} />
                )}>
                <BudgetForm key={formKey.current}
                  setup={setup} editing={locked ? null : editing} locked={locked} onSave={save} onRemove={remove}
                  preferredCategoryId={newCategoryId} onCancel={() => setEditing(null)} submitRef={createButton} />
              </DistortionWave>
            </div>
          </div>
        )}
      </main>
      </div>
    </div>
  );
}

// The wave colour for a removal: the design system's red (danger) in its bright form.
const REMOVE_RED = '#e5484d';

const STATUS = { ontrack: 'On track', alert: 'Alert', exceeded: 'Exceeded' };
const statusOf = (b) => (b.exceeded ? 'exceeded' : b.threshold_reached ? 'alert' : 'ontrack');

function BudgetTable({ setup, editingId, locked, categoryHref, onEdit, onAdd }) {
  const { budgets, plan_year: planYear } = setup;
  const used = new Set(budgets.map((b) => b.category_id));
  const open = (setup.categories ?? []).filter((c) => !used.has(c.category_id));
  const budgeted = budgets.reduce((sum, b) => sum + Number(b.amount), 0);
  return (
    <section className="panel setup-card" aria-label="Budgets for this plan year">
      <div className="setup-card__head">
        <h2 className="panel__title">
          Budgets <span className="muted">{planYear.year} · {formatRange(planYear.start_date, planYear.end_date)}</span>
        </h2>
        {budgets.length > 0 && (
          <p className="setup__summary" data-testid="budgeted-total">
            {formatMoney(budgeted)} budgeted in {budgets.length} {budgets.length === 1 ? 'category' : 'categories'}
          </p>
        )}
      </div>
      {locked && budgets.length > 0 && (
        <p className="setup__locked" role="note">
          🔒 {planYear.year} is a history year. Its budgets can&apos;t be added, edited or removed.
        </p>
      )}
      {budgets.length === 0 ? (
        <p className="empty">No category budgets for this plan year yet.</p>
      ) : (
        <ul className="setup-list">
          {budgets.map((b) => (
            <li key={b.budget_id} data-testid={`setup-${b.budget_id}`}
              className={`setup-row${b.exceeded ? ' exceeded' : ''}${b.budget_id === editingId ? ' setup__row--editing' : ''}`}>
              <span className="budgets__icon" style={{ color: colorFor(b.category) }} aria-hidden="true">
                <Icon name={iconFor(b.category)} />
              </span>
              <div className="setup-row__main">
                <div className="setup-row__top">
                  <span className="budgets__name">
                    {categoryHref && b.remaining > 0 ? (   // nothing to shop for at $0 left
                      <a className="budgets__name-link" href={categoryHref(b)}
                        title={`See eligible ${b.category.toLowerCase()} products`}>{b.category}</a>
                    ) : b.category}
                    <span className={`cw-badge cw-badge--${statusOf(b)}`}>{STATUS[statusOf(b)]}</span>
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
                    background: b.exceeded ? 'var(--danger-fill)'
                      : b.threshold_reached ? 'var(--warning-fill)' : colorFor(b.category) }} />
                  <span className="tick" style={{ left: `${percentOf(b.alert_threshold, 100)}%` }}
                    title={`Alert at ${b.alert_threshold}%`} />
                </div>
                <p className="setup-row__meta">
                  Alert at {b.alert_threshold}% ({formatMoney(b.threshold_amount)})
                  {b.exceeded && <strong className="budgets__alert"> · {overBudgetText(b).replace('⚠ ', '')}</strong>}
                  {!b.exceeded && b.threshold_reached
                    && <strong className="budgets__alert"> · Threshold reached</strong>}
                </p>
              </div>
              <button type="button" className="setup__edit" onClick={() => onEdit(b)}
                disabled={locked}
                title={locked ? "History year budgets can't be edited" : undefined}
                aria-label={`Edit ${b.category} budget`}><Icon name="pencil" />Edit</button>
            </li>
          ))}
        </ul>
      )}
      {!locked && open.length > 0 && (
        <div className="setup__open" aria-label="Categories without a budget" role="group">
          <p className="setup__open-title">
            Categories without a budget <span className="setup__open-count">{open.length}</span>
          </p>
          {/* Same columns as the budget rows above: icon, name, and the button where Edit sits */}
          {open.map((c) => (
            <div key={c.category_id} className="setup__open-row">
              <span className="budgets__icon" style={{ color: colorFor(c.category_name) }} aria-hidden="true">
                <Icon name={iconFor(c.category_name)} />
              </span>
              <span className="setup__open-name">{c.category_name}</span>
              <button type="button" className="setup__edit setup__add" onClick={() => onAdd(c.category_id)}
                aria-label={`Add a ${c.category_name} budget`}>
                <Icon name="plus" />Add budget
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function BudgetForm({
  setup, editing, locked, onSave, onRemove, onCancel, preferredCategoryId = null, submitRef = null,
}) {
  const { plan_year: planYear } = setup;
  const used = new Set(setup.budgets.map((b) => b.category_id));
  const open = setup.categories.filter((c) => !used.has(c.category_id));
  const [chosenId, setCategoryId] = useState(
    open.some((c) => c.category_id === preferredCategoryId) ? preferredCategoryId : open[0]?.category_id ?? '');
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
  const confirmRef = useRef(null);
  // "+ Add budget" on a category: the form opens with it chosen, ready for the amount.
  useEffect(() => {
    if (preferredCategoryId && !editing) formRef.current?.querySelector('[data-field="amount"]')?.focus();
  }, [preferredCategoryId, editing]);

  if (locked) {
    return (
      <section className="panel setup-new" aria-label="New budget">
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
      <section className="panel setup-new" aria-label="New budget">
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
      await onRemove(editing, confirmRef.current?.getBoundingClientRect());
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
    <section className="panel setup-new" aria-label={editing ? `Edit ${editing.category} budget` : 'New budget'}>
      <div className="setup-new__head">
        {editing && (   // New budget: the title alone (the chosen category already shows its icon)
          <span className="budgets__icon setup-new__icon" aria-hidden="true"
            style={{ color: colorFor(editing.category) }}>
            <Icon name={iconFor(editing.category)} />
          </span>
        )}
        <div>
          <h2 className="panel__title">{editing ? `Edit ${editing.category} budget` : 'New budget'}</h2>
          <p className="setup-new__sub">
            {editing
              ? `${formatMoney(editing.spent)} spent so far · ${formatRange(planYear.start_date, planYear.end_date)}`
              : `For the ${planYear.year} plan year · ${formatRange(planYear.start_date, planYear.end_date)}`}
          </p>
        </div>
      </div>
      <form className="setup__form" onSubmit={submit} noValidate ref={formRef}>
        {!editing && (
          <fieldset className="setup-cats">
            <legend>Category</legend>
            <div className="setup-cats__grid">
              {open.map((c) => (
                <label key={c.category_id}
                  className={`setup-cat ${c.category_id === categoryId ? 'is-on' : ''}`}
                  style={{ '--cat': colorFor(c.category_name) }}>
                  <input type="radio" name="budget-category" value={c.category_id}
                    checked={c.category_id === categoryId} onChange={() => setCategoryId(c.category_id)} />
                  <span className="setup-cat__icon" aria-hidden="true"><Icon name={iconFor(c.category_name)} /></span>
                  <span className="setup-cat__name">{c.category_name}</span>
                  <span className="setup-cat__check" aria-hidden="true"><Icon name="check" /></span>
                </label>
              ))}
            </div>
          </fieldset>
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
            <span className="setup__group-label">Budget period</span>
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
        {/* The footer keeps its place: on "Remove budget" the question appears above the same
            row, "Yes, remove" takes the spot "Remove budget" had and "Keep budget" the first spot. */}
        <div className="setup__footer" role={confirmingRemove ? 'group' : undefined}
          aria-label={confirmingRemove ? `Remove the ${editing.category} budget?` : undefined}>
          {confirmingRemove && (
            <p className="setup__confirm">
              Remove the {editing.category} budget for {planYear.year}? Its spending stays on the
              dashboard as &quot;Not budgeted&quot;.
            </p>
          )}
          <div className="setup__actions">
            {confirmingRemove ? (
              <>
                <button type="button" className="setup__cancel" onClick={() => setConfirmingRemove(false)}
                  disabled={saving}>Keep budget</button>
                <button type="button" className="setup__remove setup__remove--confirm"
                  onClick={confirmRemove} disabled={saving} aria-busy={saving || undefined} ref={confirmRef}>
                  Yes, remove
                </button>
              </>
            ) : (
              <>
                <button type="submit" className="setup__save" disabled={saving} aria-busy={saving || undefined}
                  ref={submitRef}>
                  {editing ? 'Save changes' : 'Create budget'}
                </button>
                {editing && <button type="button" className="setup__cancel" onClick={onCancel}>Cancel</button>}
                {editing && onRemove && (
                  <button type="button" className="setup__remove" onClick={() => setConfirmingRemove(true)}>
                    Remove budget
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </form>
    </section>
  );
}

// The confirmation the wave reveals: after "Create budget" or "Save changes" (green check), or
// after "Yes, remove" (red), saying what happened and offering the next step.
const RESULT_TEXT = {
  created: { title: 'Budget created', next: 'Set up another budget' },
  updated: { title: 'Budget updated', next: 'Done' },
  removed: { title: 'Budget removed', next: 'Done' },
};
function BudgetResult({ result, backHref, onDone }) {
  const removed = result.kind === 'removed';
  const text = RESULT_TEXT[result.kind] ?? RESULT_TEXT.created;
  return (
    <section className={`panel setup-new setup-done${removed ? ' setup-done--removed' : ''}`}
      aria-label={text.title}>
      <span className="setup-done__check" aria-hidden="true"><Icon name={removed ? 'trash' : 'check'} /></span>
      <h2 className="panel__title">{text.title}</h2>
      <p className="setup-done__text" role="status">{result.message}</p>
      <p className="setup-done__hint">
        {removed
          ? 'You can set it up again at any time from "Categories without a budget".'
          : `You'll get an alert when ${result.category.toLowerCase()} spending reaches its threshold.`}
      </p>
      <div className="setup-done__actions">
        <button type="button" className="setup__save" onClick={onDone}>{text.next}</button>
        <a className="cw-btn" href={backHref}>Back to dashboard</a>
      </div>
    </section>
  );
}
