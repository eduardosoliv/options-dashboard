// @vitest-environment jsdom
import { render, within } from '@testing-library/react';
import { cloneElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import TradingDashboard from './TradingDashboard.jsx';

// jsdom has no layout, so ResponsiveContainer measures 0×0 and draws nothing;
// give its chart a fixed size so the legend renders.
vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    /** @param {{ children: import('react').ReactElement }} props */
    ResponsiveContainer: ({ children }) => cloneElement(children, { width: 800, height: 280 }),
  };
});

const TRADES = [
  {
    acquired: 'Jan 5, 26',
    expires: 'Mar 20, 26',
    status: 'IN PLAY',
    ticker: 'AAA',
    contracts: 1,
    type: 'Short Put',
    premium: 300,
    riskLevel: 9000,
  },
];

describe('Overview In Play chart', () => {
  it('lists the legend as Open Positions, Premium in Play, Notional Risk', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    const card = /** @type {HTMLElement} */ (
      [...container.querySelectorAll('.rounded-xl')].find((el) =>
        el.textContent?.includes('Open Positions, Premium & Notional Risk Over Time'),
      )
    );
    const items = [...card.querySelectorAll('.recharts-legend-item')].map((el) => el.textContent);
    expect(items).toEqual(['Open Positions', 'Premium in Play', 'Notional Risk']);
  });

  it('shows open positions, premium in play and notional risk totals', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    const card = /** @type {HTMLElement} */ (
      [...container.querySelectorAll('.rounded-xl')].find((el) =>
        el.textContent?.includes('Open Positions, Premium & Notional Risk Over Time'),
      )
    );
    const header = within(card).getByText('In Play').parentElement?.parentElement;
    expect(header?.textContent).toContain('1$300$9,000');
  });
});
