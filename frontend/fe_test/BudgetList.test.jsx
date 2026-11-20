import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BudgetList from '../src/components/BudgetList';
import { FSA001_2026, FSA005_EXCEEDED } from './fixtures';

describe('BudgetList (FR-05, DASH-ADR-002: read-only flags)', () => {
  const names = () => [...document.querySelectorAll('.budgets__name')].map((n) => n.textContent);

  it('lists budgets largest spend first: status, spent, budget, % used and left', () => {
    render(<BudgetList budgets={FSA001_2026.budgets} planYear={2026} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Category budgets 2026');
    expect(names()).toEqual([
      'Dental', 'Vision', 'Prescriptions', 'Medical devices', 'Mental health', 'First aid', 'Other',
    ]);
    const dental = within(screen.getByTestId('budget-b-fsa001-dental'));
    expect(dental.getByText('Alert')).toHaveClass('cw-badge--alert');
    expect(screen.getByTestId('spent-b-fsa001-dental')).toHaveTextContent('$300');
    expect(screen.getByTestId('amount-b-fsa001-dental')).toHaveTextContent('$400');
    expect(dental.getByText('75%')).toBeInTheDocument();
    expect(screen.getByTestId('left-b-fsa001-dental')).toHaveTextContent('$100');
    expect(within(screen.getByTestId('budget-b-fsa001-vision')).getByText('On track')).toBeInTheDocument();
  });

  it('Sort switches between most spent and % used', async () => {
    render(<BudgetList budgets={FSA001_2026.budgets} planYear={2026} />);
    await userEvent.click(screen.getByRole('button', { name: /Sort: Most spent/ }));
    expect(names().slice(0, 3)).toEqual(['Dental', 'Vision', 'Medical devices']);   // 75%, 60%, 50%
    expect(screen.getByRole('button', { name: /Sort: % used/ })).toBeInTheDocument();
  });

  it('adds a Not budgeted row for spending outside every budget, and Manage opens setup', () => {
    const budgets = FSA001_2026.budgets.slice(0, 1);                     // Dental only
    render(<BudgetList budgets={budgets} planYear={2026} balance={FSA001_2026.balance}
      transactions={FSA001_2026.transactions} setupHref="/budget-setup" />);
    const row = screen.getByTestId('not-budgeted');
    expect(row).toHaveTextContent('Not budgeted: Vision, Prescriptions, Medical devices, Mental health, First aid, Other');
    expect(row).toHaveTextContent('$529 spent');
    expect(screen.getByRole('link', { name: 'Manage' })).toHaveAttribute('href', '/budget-setup');
  });

  it('shows the threshold alert only when the API flag is set', () => {
    render(<BudgetList budgets={FSA001_2026.budgets} planYear={2026} />);
    const dental = screen.getByTestId('budget-b-fsa001-dental');
    expect(within(dental).getByText('⚠ Alert: 75% threshold reached')).toBeInTheDocument();
    expect(within(screen.getByTestId('budget-b-fsa001-vision')).queryByText(/Alert/)).not.toBeInTheDocument();
  });

  it('draws the fill as spent/amount and a tick at the alert threshold', () => {
    render(<BudgetList budgets={FSA001_2026.budgets} planYear={2026} />);
    expect(screen.getByTestId('budget-fill-b-fsa001-dental').style.width).toBe('75%');
    expect(screen.getByTestId('budget-tick-b-fsa001-dental').style.left).toBe('75%');
  });

  it('marks an exceeded budget and caps its bar at 100%', () => {
    render(<BudgetList budgets={FSA005_EXCEEDED.budgets} planYear={2026} />);
    expect(screen.getByText('⚠ Budget exceeded')).toBeInTheDocument();
    expect(screen.queryByText(/threshold reached/)).not.toBeInTheDocument();
    expect(screen.getByTestId('budget-fill-b-fsa005-dental').style.width).toBe('100%');
    expect(screen.getByTestId('spent-b-fsa005-dental')).toHaveTextContent('$850');
    expect(screen.getByTestId('left-b-fsa005-dental')).toHaveTextContent('$0');  // DASH-ADR-016
    expect(within(screen.getByTestId('budget-b-fsa005-dental')).getByText('Exceeded')).toBeInTheDocument();
  });

  it('shows an empty state; "Set up a budget" is disabled without a link', () => {
    render(<BudgetList budgets={[]} planYear={2025} />);
    expect(screen.getByText(/no category budgets/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Set up a budget' })).toBeDisabled();
  });

  it('each budget gets an Edit link to that budget on the budget setup page', () => {
    render(<BudgetList budgets={FSA005_EXCEEDED.budgets} planYear={2026}
      editHref={(b) => `/budget-setup?budget_id=${b.budget_id}`} />);
    expect(screen.getByRole('link', { name: 'Edit Dental budget' }))
      .toHaveAttribute('href', '/budget-setup?budget_id=b-fsa005-dental');
  });

  it('shows no Edit link when no link is given', () => {
    render(<BudgetList budgets={FSA005_EXCEEDED.budgets} planYear={2026} />);
    expect(screen.queryByRole('link', { name: /^Edit / })).not.toBeInTheDocument();
  });

  it('"Set up a budget" links to the budget setup page when given a link', () => {
    render(<BudgetList budgets={[]} planYear={2027} setupHref="/budget-setup?account_id=FSA007&year=2027" />);
    expect(screen.getByRole('link', { name: '+ Set up a budget' }))
      .toHaveAttribute('href', '/budget-setup?account_id=FSA007&year=2027');
  });

  it('"Eligible Products" shows only with a products link and only for budgets with money left', () => {
    const budgets = [
      { ...FSA005_EXCEEDED.budgets[0] },                                     // $0 left
      { ...FSA001_2026.budgets[0] },                                         // Dental, $100 left
    ];
    const { rerender } = render(<BudgetList budgets={budgets} planYear={2026} />);
    expect(screen.queryByRole('link', { name: /Eligible Products/ })).not.toBeInTheDocument();
    rerender(<BudgetList budgets={budgets} planYear={2026} productsHref={(b) => `/products?budget_id=${b.budget_id}`} />);
    const links = screen.getAllByRole('link', { name: /Eligible Products/ });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName('Eligible Products for Dental');
    expect(links[0]).toHaveAttribute('href', '/products?budget_id=b-fsa001-dental');
    expect(within(links[0]).getByText('Shop eligible products')).toHaveClass('budgets__tooltip');   // hover text
    expect(within(screen.getByTestId('budget-b-fsa005-dental')).queryByRole('link', { name: /Eligible/ }))
      .not.toBeInTheDocument();
  });
});
