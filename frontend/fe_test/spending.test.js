import { dayOfYear, niceSteps, periodOf, spendingSeries } from '../src/utils/spending';
import { FSA001_2026 } from './fixtures';

const { transactions } = FSA001_2026;

describe('spending series (dot-matrix chart data)', () => {
  it('counts days and periods in UTC, from Jan 1', () => {
    expect(dayOfYear('2026-01-01')).toBe(0);
    expect(dayOfYear('2026-12-31')).toBe(364);
    expect(periodOf('2026-12-31', 'weekly')).toBe(51);   // the last days fold into week 52
    expect(periodOf('2026-03-09', 'monthly')).toBe(2);
  });

  it('spent per month adds up to the total spent so far', () => {
    const s = spendingSeries({ transactions, range: 'monthly', view: 'spent', today: '2026-10-16' });
    expect(s.n).toBe(12);
    expect(s.values.slice(0, 10).reduce((a, v) => a + v, 0)).toBe(829);
    expect(s.values.slice(10)).toEqual([null, null]);
  });

  it('ignores anything after today', () => {
    const s = spendingSeries({ transactions, range: 'monthly', view: 'spent', today: '2026-03-04' });
    expect(s.values[2]).toBe(350);
  });

  it('remaining never goes below zero', () => {
    const s = spendingSeries({
      transactions, range: 'monthly', view: 'remaining', category: 'Dental', today: '2026-10-16', start: 250,
    });
    expect(s.values[0]).toBe(150);
    expect(s.values[2]).toBe(0);
  });

  it('"Not budgeted" keeps only categories without a budget', () => {
    const s = spendingSeries({
      transactions, range: 'monthly', view: 'spent', category: 'Not budgeted',
      budgeted: ['Dental', 'Vision', 'Prescriptions'], today: '2026-10-16',
    });
    expect(s.values[2]).toBe(259);
    expect(s.values[0]).toBe(0);
  });

  it('axis steps are round numbers that cover the max', () => {
    expect(niceSteps(379)).toEqual({ step: 100, top: 400 });
    expect(niceSteps(2000)).toEqual({ step: 500, top: 2000 });
    expect(niceSteps(0)).toEqual({ step: 0.25, top: 1 });
  });
});
