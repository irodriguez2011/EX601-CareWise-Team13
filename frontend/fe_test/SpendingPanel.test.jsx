import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SpendingPanel from '../src/components/SpendingPanel';
import { FSA001_2026 } from './fixtures';

// These tests read the Graph view (the number beside the chart); the dashboard opens on
// By category unless Graph was picked before, so start each test with Graph picked.
beforeEach(() => { window.localStorage.setItem('carewise-spending-chart', JSON.stringify('graph')); });

const { balance, budgets, transactions } = FSA001_2026;

function renderPanel(props = {}) {
  const onChangeType = vi.fn();
  render(<SpendingPanel balance={balance} budgets={budgets} transactions={transactions} planYear={2026}
    balanceType="spent" onChangeType={onChangeType} today="2026-10-16" showToday {...props} />);
  return onChangeType;
}

describe('SpendingPanel (dashboard spending: one chart at a time)', () => {
  it('opens on By category (the donut) the first time, and remembers a switch to Graph', async () => {
    window.localStorage.clear();
    renderPanel();
    expect(screen.getByRole('tab', { name: 'By category' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('donut-total')).toHaveTextContent('$829');
    await userEvent.click(screen.getByRole('tab', { name: 'Graph' }));
    expect(window.localStorage.getItem('carewise-spending-chart')).toBe('"graph"');
  });

  it('opens on the graph with the spent number beside it', () => {
    renderPanel();
    expect(screen.getByRole('tab', { name: 'Graph' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('balance-spent')).toHaveTextContent('$829');
    expect(screen.getByTestId('balance-bar').style.width).toBe('41.45%');
    // one view of the year, month by month: no Weekly | Monthly switch
    expect(screen.queryByRole('tablist', { name: 'Range' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Monthly' })).not.toBeInTheDocument();
  });

  it('the Spent | Remaining tabs ask the dashboard to switch', async () => {
    const onChangeType = renderPanel();
    await userEvent.click(screen.getByRole('tab', { name: 'Remaining' }));
    expect(onChangeType).toHaveBeenCalledWith('remaining');
  });

  it('month by month: spent so far at the end of each month; later months are empty', () => {
    renderPanel();
    expect(screen.getByRole('img', { name: 'Spending by month in 2026' })).toBeInTheDocument();
    // spent so far at the end of each month (a running total)
    expect(screen.getByTestId('period-0')).toHaveAttribute('data-value', '100');   // January
    expect(screen.getByTestId('period-1')).toHaveAttribute('data-value', '100');   // February: nothing new
    expect(screen.getByTestId('period-2')).toHaveAttribute('data-value', '829');   // March: +729
    expect(screen.getByTestId('period-9')).toHaveAttribute('data-value', '829');   // October (today)
    expect(screen.getByTestId('period-10')).toHaveAttribute('data-value', '');     // November: not yet
  });

  it('hovering a month shows its amount', async () => {
    renderPanel();
    await userEvent.hover(screen.getByTestId('hit-2'));
    expect(screen.getByText('March 2026')).toBeInTheDocument();
    expect(screen.getByText('$829 spent so far')).toBeInTheDocument();
    // the same values are listed for screen readers
    expect(screen.getByRole('list', { name: 'Spending by month' })).toHaveTextContent('March: $829 spent so far');
  });

  it('a category: the number and chart show only that budget', async () => {
    renderPanel();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Category' }), 'Dental');
    expect(screen.getByRole('heading', { name: 'Dental · Spent' })).toBeInTheDocument();
    expect(screen.getByTestId('balance-spent')).toHaveTextContent('$300');
    expect(screen.getByTestId('balance-caption')).toHaveTextContent('of $400 budgeted');
    expect(screen.getByTestId('period-0')).toHaveAttribute('data-value', '100');   // January
    expect(screen.getByTestId('period-2')).toHaveAttribute('data-value', '300');   // March: 100 + 200
    expect(screen.getByTestId('period-10')).toHaveAttribute('data-value', '');     // November: not yet
  });

  it('remaining: what is left after each month, starting from the total', () => {
    renderPanel({ balanceType: 'remaining' });
    expect(screen.getByTestId('balance-remaining')).toHaveTextContent('$1,171');
    expect(screen.getByTestId('period-0')).toHaveAttribute('data-value', '1900');
    expect(screen.getByTestId('period-2')).toHaveAttribute('data-value', '1171');
    expect(screen.getByTestId('period-9')).toHaveAttribute('data-value', '1171');
  });

  it('"Not budgeted" is a filter only when money was spent outside every budget', async () => {
    const outside = { ...balance, spent: 1000 };
    renderPanel({ balance: outside });
    const select = screen.getByRole('combobox', { name: 'Category' });
    expect(within(select).getByRole('option', { name: 'Not budgeted' })).toBeInTheDocument();
    await userEvent.selectOptions(select, 'Not budgeted');
    expect(screen.getByTestId('balance-spent')).toHaveTextContent('$171');
    expect(screen.getByTestId('balance-caption')).toHaveTextContent('spent outside any budget');
  });

  it('the donut hides the number and the filter (no second price)', async () => {
    renderPanel();
    await userEvent.click(screen.getByRole('tab', { name: 'By category' }));
    expect(screen.getByTestId('donut-total')).toHaveTextContent('$829');
    expect(screen.queryByTestId('balance-spent')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Category' })).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'By category' })).toBeInTheDocument();   // legend stays
  });

  it('spending above the plan-year total turns the bar red', () => {
    renderPanel({ balance: { total: 800, spent: 1000, remaining: 0 } });
    expect(screen.getByTestId('balance-bar')).toHaveClass('fill--over');
    expect(screen.getByTestId('balance-bar').style.width).toBe('100%');
  });

  it('shows the planned-purchases chip only when something is planned', () => {
    const withPlan = budgets.map((b) => (b.category === 'Dental' ? { ...b, planned: 57.97 } : b));
    renderPanel({ budgets: withPlan });
    expect(screen.getByTestId('planned-chip')).toHaveTextContent('$57.97 planned, not yet spent');
  });

  it('no chip when nothing is planned; an overspent budget says how far over', async () => {
    const over = budgets.map((b) => (b.category === 'Dental'
      ? { ...b, spent: 450, remaining: 0, exceeded: true, over_by: 50 } : b));
    renderPanel({ budgets: over });
    expect(screen.queryByTestId('planned-chip')).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Category' }), 'Dental');
    expect(screen.getByRole('status')).toHaveTextContent('⚠ Over budget by $50');
    expect(screen.getByTestId('balance-bar')).toHaveClass('fill--over');
  });
});
