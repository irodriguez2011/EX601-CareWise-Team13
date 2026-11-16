import { render, screen } from '@testing-library/react';
import BalanceBars from '../src/components/BalanceBars';

describe('BalanceBars (FR-01)', () => {
  it('shows spent and total with spent as a share of total', () => {
    render(<BalanceBars balance={{ total: 2000, spent: 829, remaining: 1171 }} />);
    expect(screen.getByTestId('balance-spent')).toHaveTextContent('$829');
    expect(screen.getByTestId('balance-total')).toHaveTextContent('$2,000');
    expect(screen.getByTestId('bar-spent').style.width).toBe('41.45%');
    expect(screen.getByTestId('bar-total').style.width).toBe('100%');
  });

  it('caps the spent bar at 100% when overspent', () => {
    render(<BalanceBars balance={{ total: 800, spent: 850, remaining: 0 }} />);
    expect(screen.getByTestId('bar-spent').style.width).toBe('100%');
  });

  it('shows the grace-period year only when the API sends one', () => {
    const { rerender } = render(<BalanceBars balance={{ total: 1, spent: 0, remaining: 1 }} graceBalance={null} />);
    expect(screen.queryByTestId('grace-balance')).not.toBeInTheDocument();
    rerender(<BalanceBars balance={{ total: 1, spent: 0, remaining: 1 }}
      graceBalance={{ plan_year: 2025, total: 1500, spent: 500, remaining: 1000 }} />);
    expect(screen.getByTestId('grace-balance')).toHaveTextContent('2025 grace period · $1,000 left of $1,500');
  });

  it('shows an empty state when no plan year is active', () => {
    render(<BalanceBars balance={null} />);
    expect(screen.getByText(/no plan year is active/i)).toBeInTheDocument();
  });
});
