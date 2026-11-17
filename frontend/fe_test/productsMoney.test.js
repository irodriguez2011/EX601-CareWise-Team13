import { centsToText, formatUsd, toCents } from '../src/components/products/money';

describe('Products money helpers', () => {
  it('always shows two decimals, like the wireframe', () => {
    expect(formatUsd('400.00')).toBe('$400.00');
    expect(formatUsd('1234.5')).toBe('$1,234.50');
  });

  it('shows a dash instead of $NaN for missing or bad values', () => {
    expect(formatUsd(null)).toBe('—');
    expect(formatUsd(undefined)).toBe('—');
    expect(formatUsd('abc')).toBe('—');
  });

  it('turns money text into whole cents without float drift', () => {
    expect(toCents('42.03')).toBe(4203);
    expect(toCents('0.29')).toBe(29);          // 0.29 * 100 is 28.999999999999996 in floats
    expect(toCents('-29.98')).toBe(-2998);
    expect(centsToText(17.99 * 300 - 4203)).toBe('11.94');
  });
});
