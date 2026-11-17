import { render, screen } from '@testing-library/react';
import OverLimitNotice from '../src/components/OverLimitNotice';

const MSG = 'You have spent over $0.01 of the 2026 allowable FSA total. Please check your account.';

describe('OverLimitNotice (gap G1, DASH-ADR-016)', () => {
  it('shows the backend message as an alert', () => {
    render(<OverLimitNotice messages={[MSG]} />);
    expect(screen.getByRole('alert')).toHaveTextContent(MSG);
  });

  it('shows one alert per plan year that is over (current and grace year)', () => {
    const grace = 'You have spent over $50 of the 2025 allowable FSA total. Please check your account.';
    render(<OverLimitNotice messages={[MSG, grace]} />);
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual(
      [expect.stringContaining(MSG), expect.stringContaining(grace)]);
  });

  it.each([[undefined], [null], [[]]])('renders nothing for %j', (messages) => {
    const { container } = render(<OverLimitNotice messages={messages} />);
    expect(container).toBeEmptyDOMElement();
  });
});
