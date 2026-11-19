import { render, screen } from '@testing-library/react';
import DeadlineNotice, { splitNotice } from '../src/components/DeadlineNotice';

describe('DeadlineNotice (FR-03, FR-04)', () => {
  it('shows the backend message as an alert, amount and days in bold', () => {
    render(<DeadlineNotice message="$1,171 will expire in 76 days on Dec 31, 2026." />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('$1,171 will expire in 76 days on Dec 31, 2026.');
    expect(screen.getByText('$1,171 will expire in 76 days').tagName).toBe('STRONG');
    expect(screen.getByText('on Dec 31, 2026.').tagName).toBe('SPAN');
  });

  it('shows the grace-period deadline the backend chose', () => {
    render(<DeadlineNotice message="$1,500 will expire on Mar 31, 2027 after 75 days grace period ends." />);
    expect(screen.getByRole('alert')).toHaveTextContent('$1,500 will expire on Mar 31, 2027 after 75 days grace period ends.');
  });

  it('renders nothing when there is no active notice (e.g. after the final deadline)', () => {
    const { container } = render(<DeadlineNotice message={null} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('handles "today" and messages without a second sentence', () => {
    expect(splitNotice('$20 will expire today on Dec 31, 2026.')).toEqual(['$20 will expire today', 'on Dec 31, 2026.']);
    expect(splitNotice('Funds expire soon')).toEqual(['Funds expire soon', '']);
  });

  it('grace period: the date is in bold, then "after N days grace period ends."', () => {
    expect(splitNotice('$600 will expire on Mar 31, 2027 after 80 days grace period ends.'))
      .toEqual(['$600 will expire on Mar 31, 2027', 'after 80 days grace period ends.']);
    expect(splitNotice('$600 will expire today on Mar 31, 2027 when the grace period ends.'))
      .toEqual(['$600 will expire today on Mar 31, 2027', 'when the grace period ends.']);
  });
});
