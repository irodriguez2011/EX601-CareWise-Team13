// Budget setup form checks (FR-06, FR-07). They run before anything is sent, so the user
// sees a plain message next to the field instead of the backend's raw validation text.
// The backend still enforces every rule; serverFieldErrors() rewords its replies too.

const MONEY = /^\d+(\.\d{1,2})?$/;
const WHOLE = /^\d+$/;

export const MESSAGES = {
  amountMissing: 'Enter a budget amount.',
  amountFormat: 'Enter the amount as a number, like 250 or 250.50.',
  amountZero: 'The budget amount must be more than $0. To stop budgeting this category, cancel instead.',
  amountCents: 'Use at most 2 decimal places (cents).',
  thresholdMissing: 'Enter an alert threshold.',
  thresholdFormat: 'Enter a whole percent, like 75.',
  thresholdRange: 'The alert threshold must be between 1% and 100%.',
  datesMissing: 'Choose a start and an end date.',
  datesOrder: 'The end date must be on or after the start date.',
};

/** Field errors for the form, or {} when it can be sent. Dates only apply to a new budget. */
export function validateBudgetForm({ amount, threshold, startDate, endDate, planYear, isNew }) {
  const errors = {};
  const a = String(amount ?? '').trim();
  if (a === '') errors.amount = MESSAGES.amountMissing;
  else if (Number.isNaN(Number(a))) errors.amount = MESSAGES.amountFormat;
  else if (Number(a) <= 0) errors.amount = MESSAGES.amountZero;
  else if (!MONEY.test(a)) errors.amount = /^\d+\.\d{3,}$/.test(a) ? MESSAGES.amountCents : MESSAGES.amountFormat;

  const t = String(threshold ?? '').trim();
  if (t === '') errors.threshold = MESSAGES.thresholdMissing;
  else if (!WHOLE.test(t)) errors.threshold = /^-?\d+$/.test(t) ? MESSAGES.thresholdRange : MESSAGES.thresholdFormat;
  else if (Number(t) < 1 || Number(t) > 100) errors.threshold = MESSAGES.thresholdRange;

  if (isNew && planYear) {
    const range = `${planYear.year} plan year (${planYear.start_date} to ${planYear.end_date})`;
    if (!startDate || !endDate) errors.dates = MESSAGES.datesMissing;
    else if (startDate < planYear.start_date || endDate > planYear.end_date) {
      errors.dates = `Both dates must be inside the ${range}.`;
    } else if (endDate < startDate) errors.dates = MESSAGES.datesOrder;
  }
  return errors;
}

/** First letter upper case, ending with a full stop. */
function sentence(text) {
  const t = String(text).trim();
  if (!t) return t;
  const s = t[0].toUpperCase() + t.slice(1);
  return /[.!?]$/.test(s) ? s : `${s}.`;
}

/**
 * Turns a rejected save (ApiError message, possibly "field: msg; field: msg") into field
 * errors the form can show. Pydantic's "Input should be a valid decimal" style text is
 * replaced by the same wording as the form checks; the backend's own rules are kept,
 * only tidied into a sentence.
 */
export function serverFieldErrors(message) {
  const errors = {};
  String(message ?? '').split('; ').filter(Boolean).forEach((part) => {
    const lower = part.toLowerCase();
    let field = 'form';
    if (lower.startsWith('budget amount')) field = 'amount';
    else if (lower.startsWith('alert threshold')) field = 'threshold';
    else if (/date|period|ends? before|starts?/.test(lower)) field = 'dates';

    let text;
    if (/valid decimal|valid number/.test(lower)) {
      text = field === 'threshold' ? MESSAGES.thresholdMissing : MESSAGES.amountMissing;
    } else if (/decimal places/.test(lower)) {
      text = field === 'threshold' ? MESSAGES.thresholdFormat : MESSAGES.amountCents;
    } else if (/max_digits|digits in total/.test(lower)) {
      text = 'That number is too large.';
    } else {
      text = sentence(part.replace(/^(budget amount|alert threshold): /i, ''));
    }
    errors[field] = errors[field] ? `${errors[field]} ${text}` : text;
  });
  return errors;
}
