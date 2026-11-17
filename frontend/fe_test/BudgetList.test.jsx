import { render, screen, within } from '@testing-library/react';
import BudgetList from '../src/components/BudgetList';
import { FSA001_2026, FSA005_EXCEEDED } from './fixtures';

describe('BudgetList (FR-05, DASH-ADR-002: read-only flags)', () => {
  it('lists budgets largest spend first with "$x of $y · $z left"', () => {
    render(<BudgetList budgets={FSA001_2026.budgets} planYear={2026} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Category budgets 2026');
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((r) => r.querySelector('.budgets__name').textContent)).toEqual([
      'Dental', 'Vision', 'Prescriptions', 'Medical devices', 'Mental health', 'First aid', 'Other',
    ]);
    expect(rows[0]).toHaveTextContent('$300 of $400 · $100 left');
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
    expect(screen.getByTestId('budget-b-fsa005-dental')).toHaveTextContent('$850 of $500 · $0 left');  // DASH-ADR-016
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
