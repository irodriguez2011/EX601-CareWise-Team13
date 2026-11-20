import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CategoryDonut, { buildSegments } from '../src/components/CategoryDonut';
import { FSA001_2026 } from './fixtures';

const { budgets, balance } = FSA001_2026;

describe('CategoryDonut (the spending panel\'s "By category" view)', () => {
  it('shows the API spent total and the number of categories in the centre', () => {
    render(<CategoryDonut budgets={budgets} balance={balance} balanceType="spent" />);
    expect(screen.getByTestId('donut-total')).toHaveTextContent('$829');
    expect(screen.getByText('spent in 7 categories')).toBeInTheDocument();
    // the amount is shown once, inside the ring: no tabs or second total here
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('lists every category with its amount, largest spend first', () => {
    render(<CategoryDonut budgets={budgets} balance={balance} balanceType="spent" />);
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items[0]).toBe('Dental$300');
    expect(items[1]).toBe('Vision$150');
    expect(items).toContain('Other$30');
    expect(items).toHaveLength(7); // budgets add up to $829: nothing outside a budget
  });

  it('remaining tab: centre is balance.remaining, gap shown as Not budgeted', () => {
    render(<CategoryDonut budgets={budgets} balance={balance} balanceType="remaining" />);
    expect(screen.getByTestId('donut-total')).toHaveTextContent('$1,171');
    // budgets leave $821; $350 of the remaining balance is not in any budget
    expect(screen.getByTestId('legend-not-budgeted')).toHaveTextContent('Not budgeted$350');
  });

  it('hovering a legend item shows that category in the centre', async () => {
    render(<CategoryDonut budgets={budgets} balance={balance} balanceType="spent" />);
    await userEvent.hover(screen.getByTestId('legend-b-fsa001-vision'));
    expect(screen.getByText('Vision', { selector: '.donut__caption' })).toBeInTheDocument();
  });

  it('buildSegments ignores negative remaining and keeps colours per category', () => {
    const segs = buildSegments(
      [{ budget_id: 'x', category: 'Dental', spent: 850, remaining: -350 }],
      { spent: 850, remaining: 0 }, 'remaining');
    expect(segs).toEqual([{ key: 'x', label: 'Dental', value: 0, color: 'var(--cat-dental)' }]);
  });
});
