import { MESSAGES, serverFieldErrors, validateBudgetForm } from '../src/utils/budgetValidation';

const PLAN_YEAR = { year: 2026, start_date: '2026-01-01', end_date: '2026-12-31' };
const ok = { amount: '250', threshold: '75', startDate: '2026-01-01', endDate: '2026-12-31', planYear: PLAN_YEAR, isNew: true };

describe('validateBudgetForm', () => {
  it('accepts a whole or 2-decimal amount and a 1-100 threshold', () => {
    expect(validateBudgetForm(ok)).toEqual({});
    expect(validateBudgetForm({ ...ok, amount: '250.50', threshold: '100' })).toEqual({});
    expect(validateBudgetForm({ ...ok, amount: ' 0.01 ', threshold: '1' })).toEqual({});
  });

  it.each([
    ['', MESSAGES.amountMissing],
    ['   ', MESSAGES.amountMissing],
    ['abc', MESSAGES.amountFormat],
    ['0', MESSAGES.amountZero],
    ['-5', MESSAGES.amountZero],
    ['10.001', MESSAGES.amountCents],
    ['1e3', MESSAGES.amountFormat],
  ])('amount %j -> %s', (amount, message) => {
    expect(validateBudgetForm({ ...ok, amount }).amount).toBe(message);
  });

  it.each([
    ['', MESSAGES.thresholdMissing],
    ['0', MESSAGES.thresholdRange],
    ['101', MESSAGES.thresholdRange],
    ['-5', MESSAGES.thresholdRange],
    ['75.5', MESSAGES.thresholdFormat],
  ])('threshold %j -> %s', (threshold, message) => {
    expect(validateBudgetForm({ ...ok, threshold }).threshold).toBe(message);
  });

  it('checks the dates of a new budget only', () => {
    expect(validateBudgetForm({ ...ok, startDate: '' }).dates).toBe(MESSAGES.datesMissing);
    expect(validateBudgetForm({ ...ok, startDate: '2026-06-01', endDate: '2026-02-01' }).dates).toBe(MESSAGES.datesOrder);
    expect(validateBudgetForm({ ...ok, endDate: '2027-01-31' }).dates)
      .toBe('Both dates must be inside the 2026 plan year (2026-01-01 to 2026-12-31).');
    expect(validateBudgetForm({ ...ok, startDate: '', isNew: false })).toEqual({});
  });
});

describe('serverFieldErrors', () => {
  it('replaces FastAPI parsing text with the form wording, per field', () => {
    expect(serverFieldErrors('budget amount: Input should be a valid decimal; alert threshold: Input should be a valid decimal'))
      .toEqual({ amount: MESSAGES.amountMissing, threshold: MESSAGES.thresholdMissing });
    expect(serverFieldErrors('budget amount: Decimal input should have no more than 2 decimal places'))
      .toEqual({ amount: MESSAGES.amountCents });
  });

  it("keeps the backend's own rule, tidied into a sentence on the right field", () => {
    expect(serverFieldErrors('budget amount must be greater than $0'))
      .toEqual({ amount: 'Budget amount must be greater than $0.' });
    expect(serverFieldErrors('alert threshold must be above 0% and at most 100%'))
      .toEqual({ threshold: 'Alert threshold must be above 0% and at most 100%.' });
    expect(serverFieldErrors('budget must not end before it starts'))
      .toEqual({ dates: 'Budget must not end before it starts.' });
    expect(serverFieldErrors('unknown spending category: c-x'))
      .toEqual({ form: 'Unknown spending category: c-x.' });
  });
});
