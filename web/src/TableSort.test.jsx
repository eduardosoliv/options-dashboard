// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import TradingDashboard from './TradingDashboard.jsx';

// recharts' ResponsiveContainer uses ResizeObserver, which jsdom doesn't provide.
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {
      /* no-op */
    }
    unobserve() {
      /* no-op */
    }
    disconnect() {
      /* no-op */
    }
  };
});

beforeEach(() => window.history.replaceState(null, '', '/'));
afterEach(cleanup);

const WHITESPACE = /\s/;
const SORTED_BY_NOTE = /Sorted by/;

/** @param {Record<string, unknown>} t */
const trade = (t) => ({
  acquired: 'Jan 5, 26',
  expires: 'Dec 18, 26',
  status: 'IN PLAY',
  ticker: 'XXX',
  contracts: 1,
  type: 'Short Put',
  premium: 100,
  strike: 50,
  price: 50,
  buffer: null,
  riskLevel: null,
  riskCategory: null,
  duration: 30,
  estYield: null,
  closedOn: null,
  gainLoss: null,
  capital: null,
  realYield: null,
  exitPrice: null,
  premiumCollected: null,
  closeCost: null,
  ...t,
});

// Made-up tickers, every list deliberately out of order in the input.
const TRADES = [
  // In play (as of Jun 1, 26): IPB 18 days, IPC 25 days, IPA 46 days to expiry.
  trade({
    ticker: 'IPA',
    expires: 'Jul 17, 26',
    strike: 100,
    price: 102,
    buffer: 2,
    riskLevel: 10000,
    riskCategory: 'Danger',
  }),
  trade({
    ticker: 'IPB',
    expires: 'Jun 19, 26',
    strike: 100,
    price: 95,
    buffer: -5,
    riskLevel: 10000,
    riskCategory: 'ITM',
  }),
  trade({
    ticker: 'IPC',
    expires: 'Jun 26, 26',
    strike: 100,
    price: 108,
    buffer: 8,
    riskLevel: 10000,
    riskCategory: 'Alert',
  }),
  // Closed short puts: losses LSA / LSB / LSC (two assigned), one winner.
  trade({ ticker: 'LSA', status: 'CLOSED', closedOn: 'Mar 2, 26', gainLoss: -500, capital: 5000 }),
  trade({
    ticker: 'LSB',
    status: 'ASSIGNED',
    acquired: 'Dec 1, 25',
    closedOn: 'Jan 16, 26',
    gainLoss: -100,
    capital: 5000,
  }),
  trade({
    ticker: 'LSC',
    status: 'ASSIGNED',
    closedOn: 'Feb 20, 26',
    gainLoss: -900,
    capital: 5000,
  }),
  trade({ ticker: 'WNA', status: 'CLOSED', closedOn: 'Apr 1, 26', gainLoss: 300, capital: 5000 }),
  // Closed covered calls: two called away, one closed at a loss.
  trade({
    ticker: 'CCA',
    type: 'Covered Call',
    status: 'CALLED',
    closedOn: 'May 15, 26',
    gainLoss: 200,
    exitPrice: 55,
  }),
  trade({
    ticker: 'CCB',
    type: 'Covered Call',
    status: 'CALLED',
    closedOn: 'Feb 13, 26',
    gainLoss: 50,
    exitPrice: 52,
  }),
  trade({
    ticker: 'CCC',
    type: 'Covered Call',
    status: 'CLOSED',
    closedOn: 'Mar 20, 26',
    gainLoss: -30,
  }),
];

/**
 * @param {string} hash
 * @param {ReturnType<typeof trade>[]} [data]
 */
const renderOn = (hash, data = TRADES) => {
  window.history.replaceState(null, '', `#${hash}`);
  return render(<TradingDashboard tradesData={data} updatedAt="2026-06-01T12:00:00Z" />);
};

/** The table inside the card whose small uppercase label is `label`. */
const tableIn = (/** @type {HTMLElement} */ label) => {
  const table = label.closest('.rounded-xl')?.querySelector('table');
  if (!table) throw new Error(`no table under "${label.textContent}"`);
  return /** @type {HTMLElement} */ (table);
};
/** @param {string} label */
const card = (label) => tableIn(screen.getByText(label));

/** Leading ticker of each body row. */
const tickers = (/** @type {HTMLElement} */ table) =>
  Array.from(table.querySelectorAll('tbody tr')).map(
    (tr) => tr.textContent?.trim().split(WHITESPACE)[0],
  );

/** Header cells announcing a sort, as `label:direction`. */
const sorted = (/** @type {HTMLElement} */ table) =>
  within(table)
    .getAllByRole('columnheader')
    .filter((th) => th.hasAttribute('aria-sort'))
    .map((th) => `${th.textContent?.trim()}:${th.getAttribute('aria-sort')}`);

describe('P&L Analytics tables: earliest first, sorted column marked', () => {
  it('Losing Trades by closed date', () => {
    renderOn('pnl');
    const t = card('Realized Losses');
    expect(tickers(t)).toEqual(['LSB', 'LSC', 'LSA', 'CCC']);
    expect(sorted(t)).toEqual(['Closed:ascending']);
  });

  it('Assigned Short Puts by assigned date, in the second column', () => {
    renderOn('pnl');
    const t = card('Assigned Short Puts');
    expect(tickers(t)).toEqual(['LSB', 'LSC']);
    expect(sorted(t)).toEqual(['Assigned:ascending']);
    const headers = within(t)
      .getAllByRole('columnheader')
      .map((th) => th.textContent?.trim());
    expect(headers[1]).toBe('Assigned');
    expect(t.querySelector('tbody tr td:nth-child(2)')?.textContent).toBe('Jan 16, 26');
    // Total row keeps its cells under the right columns.
    expect(t.querySelectorAll('tfoot td')).toHaveLength(headers.length);
  });

  it('Per-Trade Realized Yield opens on Closed and re-sorts on click', () => {
    renderOn('pnl');
    const t = card('Short Puts · Yield');
    expect(tickers(t)).toEqual(['LSB', 'LSC', 'LSA', 'WNA']);
    expect(sorted(t)).toEqual(['Closed:ascending']);
    fireEvent.click(within(t).getByRole('columnheader', { name: 'Gain' }));
    expect(sorted(t)).toEqual(['Gain:descending']);
    expect(tickers(t)[0]).toBe('WNA');
  });

  it('Covered Calls · Called Away by called date', () => {
    renderOn('pnl');
    const t = card('Covered Calls · Called Away');
    expect(tickers(t)).toEqual(['CCB', 'CCA']);
    expect(sorted(t)).toEqual(['Called:ascending']);
  });

  it('Covered Calls · Closed by closed date', () => {
    renderOn('pnl');
    const t = card('Covered Calls · Closed');
    expect(tickers(t)).toEqual(['CCB', 'CCC', 'CCA']);
    expect(sorted(t)).toEqual(['Closed:ascending']);
  });
});

describe('In Play Analytics tables', () => {
  it('At Risk Positions by expiry', () => {
    renderOn('inplay');
    const t = card('At Risk Positions');
    expect(tickers(t)).toEqual(['IPB', 'IPC', 'IPA']);
    expect(sorted(t)).toEqual(['Expires:ascending']);
  });

  it('Expiring Soon windows by DTE', () => {
    renderOn('inplay');
    // The empty 60–90 day window shows a message instead of a table.
    const tables = screen
      .getAllByText('Open Positions')
      .filter((l) => l.closest('.rounded-xl')?.querySelector('table'))
      .map(tableIn);
    expect(tables.map(tickers)).toEqual([['IPB', 'IPC'], ['IPA']]);
    for (const t of tables) expect(sorted(t)).toEqual(['DTE:ascending']);
  });
});

describe('Risk Scenarios', () => {
  it('Assignment Matrix by buffer, without a "Sorted by" note', () => {
    renderOn('scenarios');
    const t = card('Assignment Matrix');
    expect(tickers(t)).toEqual(['IPB', 'IPA', 'IPC']);
    expect(sorted(t)).toEqual(['Buffer:ascending']);
    expect(t.closest('.rounded-xl')?.textContent).not.toMatch(SORTED_BY_NOTE);
  });
});

describe.each([
  ['puts', ['IPB', 'IPC', 'IPA']],
  ['calls', []],
])('%s ledger', (view, expected) => {
  it('opens on Expires ascending and shows the direction of the active column', () => {
    renderOn(view);
    const [t] = screen.getAllByRole('table');
    if (!t) throw new Error('no ledger table');
    expect(sorted(t)).toEqual(['Expires:ascending']);
    if (expected.length) expect(tickers(t).slice(0, expected.length)).toEqual(expected);

    const strike = within(t).getByRole('button', { name: 'Strike' });
    fireEvent.click(strike);
    expect(sorted(t)).toEqual(['Strike:descending']);
    fireEvent.click(strike);
    expect(sorted(t)).toEqual(['Strike:ascending']);
  });
});

describe('ties on the sort date', () => {
  it('Losing Trades: same close date lists the bigger loss first', () => {
    renderOn('pnl', [
      trade({ ticker: 'TSA', status: 'CLOSED', closedOn: 'Mar 2, 26', gainLoss: -100 }),
      trade({ ticker: 'TSB', status: 'CLOSED', closedOn: 'Mar 2, 26', gainLoss: -700 }),
      trade({ ticker: 'TSC', status: 'CLOSED', closedOn: 'Jan 9, 26', gainLoss: -50 }),
    ]);
    expect(tickers(card('Realized Losses'))).toEqual(['TSC', 'TSB', 'TSA']);
  });

  it('At Risk Positions: same expiry lists the smaller buffer first', () => {
    const atRisk = { strike: 100, riskLevel: 10000, riskCategory: 'Alert' };
    renderOn('inplay', [
      trade({ ...atRisk, ticker: 'TRA', expires: 'Jul 17, 26', price: 109, buffer: 9 }),
      trade({ ...atRisk, ticker: 'TRB', expires: 'Jul 17, 26', price: 106, buffer: 6 }),
      trade({ ...atRisk, ticker: 'TRC', expires: 'Jun 19, 26', price: 108, buffer: 8 }),
    ]);
    expect(tickers(card('At Risk Positions'))).toEqual(['TRC', 'TRB', 'TRA']);
  });
});
