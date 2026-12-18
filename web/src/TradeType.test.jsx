// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import TradeType from './TradeType.jsx';

afterEach(cleanup);

describe('TradeType', () => {
  it.each(['Short Put', 'Covered Call'])('renders an icon beside %s', (type) => {
    const { container } = render(<TradeType type={type} />);
    expect(container.textContent).toBe(type);
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('renders unknown types as plain text', () => {
    const { container } = render(<TradeType type="Call Spread" />);
    expect(container.textContent).toBe('Call Spread');
    expect(container.querySelector('svg')).toBeNull();
  });
});
