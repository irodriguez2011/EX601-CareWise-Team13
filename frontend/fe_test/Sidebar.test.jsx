import { render, screen } from '@testing-library/react';
import Sidebar from '../src/components/Sidebar';
import AccountSelector from '../src/components/AccountSelector';
import userEvent from '@testing-library/user-event';
import { ACCOUNTS } from './fixtures';

describe('Sidebar', () => {
  it('marks Dashboard active and links Budget setup and Products', () => {
    render(<Sidebar active="dashboard" />);
    expect(screen.getByRole('link', { name: /Dashboard/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Budget setup/ })).toHaveAttribute('href', '/budget-setup');
    expect(screen.getByRole('link', { name: /Products/ })).toHaveAttribute('href', '/products');
    expect(screen.getByText('Dummy data')).toBeInTheDocument();
  });

  it('marks Products active on the Products page and keeps the test user', () => {
    render(<Sidebar active="products" search="?user_id=u00634718&account_id=FSA007&budget_id=b-1" />);
    expect(screen.getByRole('link', { name: /Products/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Products/ })).toHaveAttribute('href', '/products?user_id=u00634718');
  });

  it('keeps the test user and date when moving between pages', () => {
    render(<Sidebar active="budget-setup" search="?user_id=u00634718&as_of=2027-01-10&year=2025" />);
    expect(screen.getByRole('link', { name: /Budget setup/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Dashboard/ }))
      .toHaveAttribute('href', '/?user_id=u00634718&as_of=2027-01-10');
  });
});

describe('AccountSelector (FR-01)', () => {
  it('lists accounts as "FSA · ****1234" and reports the selection', async () => {
    const onSelect = vi.fn();
    render(<AccountSelector accounts={ACCOUNTS} selectedId="FSA001" onSelect={onSelect} />);
    const select = screen.getByRole('combobox', { name: 'Account' });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['FSA · ****4821', 'FSA · ****7730']);
    await userEvent.selectOptions(select, 'FSA002');
    expect(onSelect).toHaveBeenCalledWith('FSA002');
  });

  it('shows a message when the user has no linked account', () => {
    render(<AccountSelector accounts={[]} selectedId={null} onSelect={() => {}} />);
    expect(screen.getByText(/no linked fsa account/i)).toBeInTheDocument();
  });
});
