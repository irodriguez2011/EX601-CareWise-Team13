import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import YearSelector from '../src/components/YearSelector';

describe('YearSelector (FR-02, ADR-001: max 3 past years)', () => {
  it('shows the current year marked "current" then the past years', () => {
    render(<YearSelector currentYear={2026} historyYears={[2025, 2024, 2023]} selectedYear={2026} onSelect={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['2026 current', '2025', '2024', '2023']);
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
  });

  it('never shows more than 3 past years', () => {
    render(<YearSelector currentYear={2026} historyYears={[2025, 2024, 2023, 2022, 2021]} selectedYear={2026} onSelect={() => {}} />);
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.queryByText('2022')).not.toBeInTheDocument();
  });

  it('calls onSelect with the clicked year', async () => {
    const onSelect = vi.fn();
    render(<YearSelector currentYear={2026} historyYears={[2025]} selectedYear={2026} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: '2025' }));
    expect(onSelect).toHaveBeenCalledWith(2025);
  });

  it('still offers the past years when no plan year is active today', () => {
    render(<YearSelector currentYear={null} historyYears={[2026, 2025, 2024]} selectedYear={null} onSelect={() => {}} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['2026', '2025', '2024']);
  });

  it('renders nothing when there are no years at all', () => {
    const { container } = render(<YearSelector currentYear={null} historyYears={[]} selectedYear={null} onSelect={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
