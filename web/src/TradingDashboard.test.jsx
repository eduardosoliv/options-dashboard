// @vitest-environment jsdom
import { fireEvent, render, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import TradingDashboard, { buildEquityCash, buildInPlayOverTime } from './TradingDashboard.jsx';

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

// The active tab lives in the URL hash; start every test on Overview.
beforeEach(() => window.history.replaceState(null, '', '/'));

// A small fixture spanning both strategies and every status/branch the
// component keys off: in-play (with risk fields), closed win, assigned loss.
const TRADES = [
  {
    acquired: 'Jun 1, 26',
    expires: 'Aug 21, 26',
    status: 'IN PLAY',
    ticker: 'MSFT',
    contracts: 1,
    type: 'Short Put',
    premium: 683.31,
    strike: 395,
    price: 381.35,
    buffer: -3.58,
    riskLevel: 39500,
    riskCategory: 'ITM',
    duration: 81,
    estYield: 7.8,
    closedOn: null,
    gainLoss: null,
    capital: null,
    realYield: null,
  },
  {
    acquired: 'Jun 4, 26',
    expires: 'Aug 21, 26',
    status: 'IN PLAY',
    ticker: 'UBER',
    contracts: 2,
    type: 'Covered Call',
    premium: 208.65,
    strike: 90,
    price: 68.55,
    buffer: 31.29,
    riskLevel: null,
    riskCategory: 'Very Safe',
    duration: 78,
    estYield: null,
    closedOn: null,
    gainLoss: null,
    capital: null,
    realYield: null,
  },
  {
    acquired: 'Dec 16, 25',
    expires: 'Jan 16, 26',
    status: 'CLOSED',
    ticker: 'JPM',
    contracts: 2,
    type: 'Short Put',
    premium: null,
    strike: 280,
    price: null,
    buffer: null,
    riskLevel: null,
    riskCategory: null,
    duration: 31,
    estYield: null,
    closedOn: 'Jan 13, 26',
    gainLoss: 266.62,
    capital: 56000,
    realYield: 6.21,
  },
  {
    acquired: 'Dec 16, 25',
    expires: 'Feb 20, 26',
    status: 'CLOSED',
    ticker: 'GOOGL',
    contracts: 1,
    type: 'Covered Call',
    premium: null,
    strike: 365,
    price: null,
    buffer: null,
    riskLevel: null,
    riskCategory: null,
    duration: 66,
    estYield: null,
    closedOn: 'Feb 11, 26',
    gainLoss: 301.32,
    capital: null,
    realYield: null,
  },
  {
    acquired: 'Nov 17, 25',
    expires: 'Feb 20, 26',
    status: 'ASSIGNED',
    ticker: 'AMZN',
    contracts: 1,
    type: 'Short Put',
    premium: null,
    strike: 435,
    price: null,
    buffer: null,
    riskLevel: null,
    riskCategory: null,
    duration: 95,
    estYield: null,
    closedOn: 'Feb 20, 26',
    gainLoss: -3201.67,
    capital: 43500,
    realYield: null,
  },
];

describe('TradingDashboard', () => {
  it('lays out Key Metrics as eight cards in order', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    const text = container.textContent;
    const keyMetrics = text.slice(text.indexOf('Key Metrics'), text.indexOf('Yield vs Benchmarks'));
    const labels = [
      'Total Trades',
      'Win Rate',
      'Realized Gains',
      'Realized Losses',
      'In Play ≤ 270 DTE',
      'Notional Risk ≤ 270 DTE',
      'In Play > 270 DTE',
      'Notional Risk > 270 DTE',
    ];
    const positions = labels.map((l) => keyMetrics.indexOf(l));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(text).toContain('Win Rate66.7%2 wins of 3 trades');
    expect(keyMetrics).not.toContain('Yield');
  });

  it('mounts with mixed trade data and renders content without throwing', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    // Stable UI chrome renders...
    expect(container.textContent).toContain('Overview');
    expect(container.textContent).toContain('Win Rate');
    // Overview is split into sections.
    for (const section of ['Key Metrics', 'Exposure & P&L', 'Winners & Losers']) {
      expect(container.textContent).toContain(section);
    }
    // ...and fixture data flows through (GOOGL is a closed trade shown on Overview).
    expect(container.textContent).toContain('GOOGL');
  });
});

describe('TradingDashboard stats and sections', () => {
  it('shows trade counts and gain/loss distribution on the overview cards', () => {
    const closedTrade = (ticker, gainLoss) => ({ ...TRADES[2], ticker, gainLoss });
    // Wins: 266.62, 301.32, 1000 · Losses: -3201.67, -98.33, -200
    const trades = [
      ...TRADES,
      closedTrade('AAPL', 1000),
      closedTrade('NVDA', -98.33),
      closedTrade('META', -200),
    ];
    const { container } = render(<TradingDashboard tradesData={trades} />);
    const text = container.textContent;
    expect(text).toContain('6 closed · 3 won · 3 lost · 2 in play');
    expect(text).toContain('Avg $522.65 · Median $301.32 · Min $266.62 · Max $1,000.00');
    expect(text).toContain('Avg -$1,166.67 · Median -$200.00 · Min -$98.33 · Max -$3,201.67');
  });
});

describe('TradingDashboard premium & assignment sections', () => {
  it('splits premium, buybacks and assignments into two sections', () => {
    // JPM closed via =(400)-(133.38); GOOGL closed with no formula (premium unknown).
    const closedKnown = { ...TRADES[2], premiumCollected: 400, closeCost: 133.38 };
    // AMZN 435P assigned at 397.85 for 513.33 premium; VEEV 250C called at 260.21.
    const assigned = { ...TRADES[4], exitPrice: 397.85, premiumCollected: 513.33 };
    const called = {
      ...TRADES[3],
      status: 'CALLED',
      ticker: 'VEEV',
      strike: 250,
      gainLoss: -703.66,
      exitPrice: 260.21,
      premiumCollected: 317.34,
    };
    // Expired via =(100)-(0): its premium must count once, not as gain + formula.
    const expired = {
      ...TRADES[2],
      status: 'EXPIRED',
      gainLoss: 100,
      premiumCollected: 100,
      closeCost: 0,
    };
    const trades = [TRADES[0], TRADES[1], closedKnown, TRADES[3], assigned, called, expired];
    const { container } = render(<TradingDashboard tradesData={trades} />);
    const text = container.textContent;
    for (const section of ['Premium & Buybacks', 'Assignments']) {
      expect(text).toContain(section);
    }
    expect(text).not.toContain('Premium, Losses & Upside');
    // Premium & Buybacks: in-play 891.96 + formula premiums 400 + 513.33 + 317.34 + 100.
    expect(text).toContain('$2,222.63In play $891.96 · excl. 1 closed w/o premium');
    expect(text).toContain(
      'Cash Used to Close$133.38Buybacks on closed trades · expired $0 · excl. 1 closed w/o premium',
    );
    // Assignments: puts row, then calls row.
    expect(text).toContain(
      'Capital Deployed$43,500Strike × shares · 1 contract · 1 trade · 1 ticker',
    );
    expect(text).toContain(
      'Puts Paper Loss (excl. premium)-$3,715.00-$3,201.67 incl. premium · at assignment price',
    );
    expect(text).toContain(
      'Capital Received$25,000Strike × shares · 1 contract · 1 trade · 1 ticker',
    );
    expect(text).toContain('Upside Given Away$1,021.00');
  });
});

/** True when every needle occurs in haystack, in the given order. */
const isInOrder = (haystack, needles) => {
  const positions = needles.map((n) => haystack.indexOf(n));
  return positions.every((p, i) => p >= 0 && (i === 0 || p > positions[i - 1]));
};

describe('TradingDashboard premium & assignment layout', () => {
  it('drops the missing-premium note once every closed trade has a formula', () => {
    const trades = TRADES.map((t) =>
      t.status === 'CLOSED' ? { ...t, premiumCollected: t.gainLoss + 10, closeCost: 10 } : t,
    );
    const { container } = render(<TradingDashboard tradesData={trades} />);
    expect(container.textContent).toContain(
      'Cash Used to Close$20.00Buybacks on closed trades · expired $0',
    );
    expect(container.textContent).not.toContain('w/o premium');
  });

  it('orders sections and cards two per row, with Total Trades only in Key Metrics', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    const text = container.textContent;
    expect(
      isInOrder(text, [
        'Key Metrics',
        'Yield vs Benchmarks',
        'Premium & Buybacks',
        'Assignments',
        'P&L Reconciliation',
      ]),
    ).toBe(true);
    const premium = text.slice(text.indexOf('Premium & Buybacks'), text.indexOf('Assignments'));
    expect(isInOrder(premium, ['Premium Collected', 'Cash Used to Close'])).toBe(true);
    const assignments = text.slice(text.indexOf('Assignments'), text.indexOf('P&L Reconciliation'));
    expect(
      isInOrder(assignments, [
        'Capital Deployed',
        'Puts Paper Loss',
        'Capital Received',
        'Upside Given Away',
      ]),
    ).toBe(true);
    // Total Trades is shown once (Key Metrics); the count-only cards are folded into sublabels.
    expect(text.split('Total Trades')).toHaveLength(2);
    expect(text).not.toContain('Puts Assigned');
    expect(text).not.toContain('Calls Assigned');
  });
});

describe('TradingDashboard assignment sublabels', () => {
  it('pluralizes assignment counts in the capital card sublabels', () => {
    const put = (ticker, contracts) => ({ ...TRADES[4], ticker, contracts, strike: 100 });
    const call = (ticker, contracts) => ({
      ...TRADES[3],
      status: 'CALLED',
      ticker,
      contracts,
      strike: 50,
    });
    const trades = [
      ...TRADES.filter((t) => t.status !== 'ASSIGNED'),
      put('AMZN', 2),
      put('NFLX', 1),
      call('VEEV', 1),
      call('VEEV', 3),
    ];
    const { container } = render(<TradingDashboard tradesData={trades} />);
    const text = container.textContent;
    // Puts: 3 contracts × 100 × $100; calls: 4 contracts × 100 × $50, one ticker.
    expect(text).toContain(
      'Capital Deployed$30,000Strike × shares · 3 contracts · 2 trades · 2 tickers',
    );
    expect(text).toContain(
      'Capital Received$20,000Strike × shares · 4 contracts · 2 trades · 1 ticker',
    );
  });

  it('shows zero assignments without breaking the section', () => {
    const trades = TRADES.filter((t) => t.status !== 'ASSIGNED');
    const { container } = render(<TradingDashboard tradesData={trades} />);
    const text = container.textContent;
    expect(text).toContain(
      'Capital Deployed$0Strike × shares · 0 contracts · 0 trades · 0 tickers',
    );
    expect(text).toContain(
      'Capital Received$0Strike × shares · 0 contracts · 0 trades · 0 tickers',
    );
  });
});

describe('TradingDashboard In Play sections', () => {
  it('splits the In Play Analytics tab into sections', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    fireEvent.click(within(container).getByRole('button', { name: 'In Play Analytics' }));
    for (const section of ['At Risk', 'Expiring Soon', 'Positions & Premium', 'Notional Risk']) {
      expect(container.textContent).toContain(section);
    }
  });

  it('keeps the active tab across a remount, as after a reload or data refresh', () => {
    const first = render(<TradingDashboard tradesData={TRADES} />);
    fireEvent.click(within(first.container).getByRole('button', { name: 'In Play Analytics' }));
    expect(window.location.hash).toBe('#inplay');
    first.unmount();
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    expect(container.textContent).toContain('Expiring Soon');
  });

  it('renders an empty state without crashing on no trades', () => {
    const { container } = render(<TradingDashboard tradesData={[]} />);
    expect(container.textContent.length).toBeGreaterThan(0);
  });
});

describe('TradingDashboard Expiring Soon windows', () => {
  // Noon local on Jun 1, 26, so an expiry N calendar days later is N days left.
  const updatedAt = new Date(2026, 5, 1, 12).toISOString();
  const expiring = [
    ['ZQA', 'Jun 30, 26'], // 29 days
    ['ZQB', 'Jul 1, 26'], // 30 days
    ['ZQC', 'Jul 30, 26'], // 59 days
    ['ZQD', 'Jul 31, 26'], // 60 days
    ['ZQE', 'Aug 30, 26'], // 90 days
    ['ZQF', 'Aug 31, 26'], // 91 days
  ].map(([ticker, expires]) => ({ ...TRADES[0], ticker, expires }));
  const windowText = (text, title, next) =>
    text.slice(text.indexOf(title), text.indexOf(next, text.indexOf(title)));

  it('buckets open positions into < 30, ≥ 30 and < 60, and ≥ 60 and ≤ 90 days', () => {
    const { container } = render(<TradingDashboard tradesData={expiring} updatedAt={updatedAt} />);
    fireEvent.click(within(container).getByRole('button', { name: 'In Play Analytics' }));
    const text = container.textContent;
    expect(text).toContain('open positions expiring within 90 days');
    const under30 = windowText(text, 'Expiring in < 30 Days', 'Expiring in ≥ 30');
    const under60 = windowText(text, 'Expiring in ≥ 30 and < 60 Days', 'Expiring in ≥ 60');
    const under90 = windowText(text, 'Expiring in ≥ 60 and ≤ 90 Days', 'Positions & Premium');
    const tickersIn = (s) => expiring.map((t) => t.ticker).filter((k) => s.includes(k));
    expect(tickersIn(under30)).toEqual(['ZQA']);
    expect(tickersIn(under60)).toEqual(['ZQB', 'ZQC']);
    expect(tickersIn(under90)).toEqual(['ZQD', 'ZQE']);
  });

  it('shows an empty message for each window with nothing expiring', () => {
    const { container } = render(<TradingDashboard tradesData={[]} updatedAt={updatedAt} />);
    fireEvent.click(within(container).getByRole('button', { name: 'In Play Analytics' }));
    expect(container.textContent).toContain('No open positions expiring in ≥ 60 and ≤ 90 days.');
  });
});

// JPM/GOOGL closed via formula, AMZN 435P assigned at 397.85, VEEV 250C called at 260.21.
const reconciled = [
  TRADES[0],
  TRADES[1],
  { ...TRADES[2], premiumCollected: 400, closeCost: 133.38 },
  { ...TRADES[3], premiumCollected: 311.32, closeCost: 10 },
  { ...TRADES[4], exitPrice: 397.85, premiumCollected: 513.33 },
  {
    ...TRADES[3],
    status: 'CALLED',
    ticker: 'VEEV',
    strike: 250,
    gainLoss: -703.66,
    exitPrice: 260.21,
    premiumCollected: 317.34,
  },
];

describe('TradingDashboard P&L Reconciliation', () => {
  it('walks premium down to Net Realized P&L', () => {
    const { container } = render(<TradingDashboard tradesData={reconciled} />);
    const text = container.textContent;
    expect(text).toContain('P&L Reconciliation');
    // 1541.99 finished premium − 143.38 buybacks − 3715 paper loss − 1021 upside = −3337.39
    expect(text).toContain('= Premium on finished trades$1,541.99');
    expect(text).toContain('− Cash Used to Close · buybacks-$143.38');
    expect(text).toContain(
      '− Puts Paper Loss (excl. premium) · assigned at below strike-$3,715.00',
    );
    expect(text).toContain('− Upside Given Away · calls called away-$1,021.00');
    expect(text).toContain('= Net Realized P&L-$3,337.39');
    expect(text).not.toContain('Unreconciled');
  });

  it('walks premium and stock capital down to Net Cash Flow', () => {
    const { container } = render(<TradingDashboard tradesData={reconciled} />);
    const text = container.textContent;
    // 2433.95 premium − 143.38 buybacks − 43500 assigned + 25000 called = −16209.43
    expect(text).toContain('+ Premium Collected · incl. in play$2,433.95');
    expect(text).toContain('− Capital Deployed · shares bought on assigned puts-$43,500.00');
    expect(text).toContain('+ Capital Received · shares sold on called calls$25,000.00');
    expect(text).toContain('= Net Cash Flow-$16,209.43');
  });

  it('handles an assigned put typed as a plain number (no formula) without NaN', () => {
    // AMZN 435P without exitPrice/premiumCollected: its −3201.67 can't be split, so it's unreconciled.
    const plain = reconciled.map((t, i) => (i === 4 ? TRADES[4] : t));
    const { container } = render(<TradingDashboard tradesData={plain} />);
    const text = container.textContent;
    expect(text).not.toContain('NaN');
    expect(text).toContain('Puts Paper Loss (excl. premium)$0.00$0.00 incl. premium');
    expect(text).toContain('Capital Deployed$43,500');
    // finished premium 1028.66 − 143.38 − 0 − 1021 = −135.72; realized −3337.39 ⇒ gap −3201.67
    expect(text).toContain('± Unreconciled · closed trades without a premium formula-$3,201.67');
    // A subtracting row keeps its minus sign even when its amount is $0.
    expect(text).toContain('− Puts Paper Loss (excl. premium) · assigned at below strike$0.00');
  });

  it('flags the gap left by closed trades without a premium formula', () => {
    const partial = reconciled.map((t, i) => (i === 3 ? TRADES[3] : t));
    const { container } = render(<TradingDashboard tradesData={partial} />);
    expect(container.textContent).toContain(
      '± Unreconciled · closed trades without a premium formula+$301.32',
    );
  });
});

describe('TradingDashboard P&L Analytics covered calls', () => {
  it('shows each closed call’s status and counts called-away calls', () => {
    const calledCall = {
      ...TRADES[3],
      status: 'CALLED',
      ticker: 'VEEV',
      strike: 250,
      gainLoss: -703.66,
    };
    const { container } = render(<TradingDashboard tradesData={[...TRADES, calledCall]} />);
    fireEvent.click(within(container).getByRole('button', { name: 'P&L Analytics' }));
    const text = container.textContent;
    expect(text).toContain('1 called away (shares sold at strike) · 1 rolled, closed or expired.');
    // Row cells: ticker, shares, strike, status.
    expect(text).toContain(['VEEV 1×', '100', '$250', 'CALLED'].join(''));
    expect(text).toContain(['GOOGL 1×', '100', '$365', 'CLOSED'].join(''));
    expect(text).not.toContain('no underlying shares sold');
  });

  it('lists called-away calls in their own table with totals', () => {
    const veev = {
      ...TRADES[3],
      status: 'CALLED',
      ticker: 'VEEV',
      strike: 250,
      closedOn: 'Sep 18, 26',
    };
    const called = [
      { ...veev, gainLoss: -703.66, exitPrice: 260.21, premiumCollected: 317.34 },
      { ...veev, strike: 260, gainLoss: 218.34, exitPrice: 260.21, premiumCollected: 239.34 },
    ];
    const { container } = render(<TradingDashboard tradesData={[...TRADES, ...called]} />);
    fireEvent.click(within(container).getByRole('button', { name: 'P&L Analytics' }));
    const text = container.textContent;
    expect(text).toContain('Called Away (2)');
    // Row: shares, strike, price at call, dates, premium, capital received, upside, gain/loss.
    expect(text).toContain(
      ['VEEV 1×', '100', '$250', '$260.21', 'Dec 16, 25', 'Sep 18, 26'].join(''),
    );
    expect(text).toContain(['$317.34', '$25,000.00', '$1,021.00', '-$703.66'].join(''));
    // 260C called at 260.21: $21 of upside.
    expect(text).toContain(['$239.34', '$26,000.00', '$21.00', '+$218.34'].join(''));
    expect(text).toContain(['Total', '$556.68', '$51,000.00', '$1,042.00', '-$485.32'].join(''));
  });

  it('shows an empty state when no calls were called away', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    fireEvent.click(within(container).getByRole('button', { name: 'P&L Analytics' }));
    expect(container.textContent).toContain('No covered calls have been called away.');
  });
});

describe('TradingDashboard short put yield', () => {
  // JPM +$266.62 on $56k over 28 days; AMZN assigned −$3,201.67 on $43.5k over 95 days.
  it('shows capital-days and capital-weighted yields, assigned puts included', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    const text = container.textContent;
    // Capital-days: (266.62 − 3201.67) ÷ (56000 × 28 + 43500 × 95) × 365 = −18.79%
    // Capital-weighted: (6.21% × 56000 − 28.28% × 43500) ÷ 99500 = −8.87%
    expect(text).toContain(
      'Short Put Yield-18.79%Annualized capital-days · -8.87% capital-weighted · 2 closed puts incl. assigned',
    );
    expect(text).not.toContain('In Play8');
  });

  it('skips closed puts with a missing date instead of corrupting the yield', () => {
    // An undated closed put can't be annualized; the result must equal the fixture-only yield.
    const undated = { ...TRADES[2], ticker: 'NFLX', closedOn: null, gainLoss: 99999 };
    const { container } = render(<TradingDashboard tradesData={[...TRADES, undated]} />);
    const text = container.textContent;
    expect(text).toContain('Short Put Yield-18.79%');
    expect(text).toContain('2 closed puts incl. assigned');
    expect(text).not.toContain('NaN');
  });

  it('shows a dash when there are no closed puts', () => {
    const { container } = render(<TradingDashboard tradesData={[TRADES[1]]} />);
    expect(container.textContent).toContain('Short Put Yield—');
  });
});

describe('TradingDashboard P&L Analytics put yields', () => {
  it('shows the same capital-days and capital-weighted yields in the footer', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    fireEvent.click(within(container).getByRole('button', { name: 'P&L Analytics' }));
    // JPM +6.21% on $56k (28 days), AMZN −28.28% on $43.5k (95 days):
    // Same figures as the Key Metrics cards (the simple mean would be −11.04%).
    expect(container.textContent).toContain(
      'Annualized -18.79% capital-days · -8.87% capital-weighted · Total gain',
    );
  });
});

describe('TradingDashboard covered call yield', () => {
  // GOOGL 365C closed: +$301.32 = $309.34 premium − $8.02 buyback, $36.5k over 57 days.
  const googl = { ...TRADES[3], premiumCollected: 309.34, closeCost: 8.02 };
  // VEEV 250C called: −$703.66 incl. $1,021 upside given away, $317.34 premium, $25k over 60 days.
  const veev = {
    ...TRADES[3],
    status: 'CALLED',
    ticker: 'VEEV',
    strike: 250,
    acquired: 'Jul 20, 26',
    closedOn: 'Sep 18, 26',
    gainLoss: -703.66,
    exitPrice: 260.21,
    premiumCollected: 317.34,
  };

  it('shows net and premium-only capital-days yield on share value', () => {
    const trades = [TRADES[0], TRADES[1], TRADES[2], googl, TRADES[4], veev];
    const { container } = render(<TradingDashboard tradesData={trades} />);
    // Σ capital-days = 36500 × 57 + 25000 × 60 = 3,580,500
    // net (301.32 − 703.66) × 365 ÷ 3,580,500 = −4.10%; premium (309.34 + 317.34) → 6.39%
    expect(container.textContent).toContain(
      'Covered Call Yield-4.10%Annualized capital-days, net of buybacks · 6.39% premium-only · 2 closed calls',
    );
  });

  it('shows a dash when only open or undated calls exist', () => {
    // UBER 90C is in play; an undated closed call can't be annualized.
    const undated = { ...TRADES[3], closedOn: null };
    const { container } = render(
      <TradingDashboard tradesData={[TRADES[0], TRADES[1], TRADES[2], undated]} />,
    );
    const text = container.textContent;
    expect(text).toContain(
      'Covered Call Yield—Annualized capital-days, net of buybacks · — premium-only · 0 closed calls',
    );
    expect(text).not.toContain('NaN');
  });

  it('computes premium-only over calls with a known premium and flags the rest', () => {
    const trades = [...TRADES.slice(0, 3), TRADES[3], TRADES[4], veev];
    const { container } = render(<TradingDashboard tradesData={trades} />);
    // GOOGL has no premium formula: premium-only uses VEEV alone, 317.34 × 365 ÷ (25000 × 60) = 7.72%
    expect(container.textContent).toContain('7.72% premium-only · 2 closed calls (1 w/o premium)');
  });
});

const BENCH = { putReturn: 7.5, tbillReturn: 4, period: 'Jan 2025 – Oct 2026' };
/** Renders the dashboard and returns the Yield vs Benchmarks section's text. */
const renderBenchmarkSection = (props, trades = TRADES) => {
  const text = render(<TradingDashboard tradesData={trades} {...props} />).container.textContent;
  return text.slice(text.indexOf('Yield vs Benchmarks'), text.indexOf('Premium & Buybacks'));
};

describe('TradingDashboard Yield vs Benchmarks', () => {
  const renderSection = renderBenchmarkSection;

  it('lays out four cards: put yield, put + T-bill, PUT benchmark, call yield', () => {
    const text = renderSection({ benchmarks: BENCH });
    expect(text).toContain('short puts vs the Cboe PutWrite Index · Jan 2025 – Oct 2026');
    expect(
      isInOrder(text, [
        'Short Put Yield',
        'Short Put + T-bill',
        'Benchmark: PutWrite (PUT)',
        'Covered Call Yield',
      ]),
    ).toBe(true);
    // Covered calls have no like-for-like index, so BuyWrite isn't shown.
    expect(text).not.toContain('BXM');
  });

  it('adds the T-bill rate to put yield and compares that with PUT', () => {
    const text = renderSection({ benchmarks: BENCH });
    // Put yield -18.79% + 4% T-bill = -14.79%, vs PUT 7.50% => -22.29 pts.
    expect(text).toContain('Short Put Yield-18.79%');
    expect(text).toContain(
      'Short Put + T-bill-14.79%Short put yield + 4.00% T-bill interest on collateral (assumed)',
    );
    expect(text).toContain(
      'Benchmark: PutWrite (PUT)7.50%Cboe S&P 500 PutWrite, annualized · you -22.29 pts (short put + T-bill)',
    );
    expect(text).toContain('Covered Call Yield5.29%');
  });
});

describe('TradingDashboard Yield vs Benchmarks edge cases', () => {
  const renderSection = renderBenchmarkSection;

  it('signs a positive spread with a plus', () => {
    const text = renderSection({ benchmarks: { ...BENCH, putReturn: -15.79 } });
    expect(text).toContain('you +1.00 pts (short put + T-bill)');
  });

  it('asks for config.toml values when benchmarks are missing', () => {
    const text = renderSection({});
    expect(text).toContain('Short Put + T-bill—Set [benchmarks] tbill_return in config.toml');
    expect(text).toContain('Benchmark: PutWrite (PUT)—Set [benchmarks] put_return in config.toml');
    expect(text).toContain('short puts vs the Cboe PutWrite IndexShort Put Yield');
  });

  it('compares raw put yield with PUT when no T-bill rate is set', () => {
    const text = renderSection({ benchmarks: { ...BENCH, tbillReturn: null } });
    expect(text).toContain('Set [benchmarks] tbill_return in config.toml');
    expect(text).toContain('you -26.29 pts (short put yield (no T-bill set))');
  });

  it('shows no spread when there is no put yield yet', () => {
    const inPlayOnly = TRADES.filter((t) => t.status === 'IN PLAY');
    const text = renderSection({ benchmarks: BENCH }, inPlayOnly);
    expect(text).toContain('Short Put + T-bill—');
    expect(text).toContain('PutWrite, annualized · no short put yield yet');
  });
});

// Minimal closed-trade row for buildEquityCash; override per test.
const eqTrade = (over) => ({
  acquired: 'Jan 5, 26',
  status: 'CLOSED',
  ticker: 'AAA',
  contracts: 1,
  premium: null,
  strike: 100,
  closedOn: 'Jan 20, 26',
  gainLoss: 0,
  premiumCollected: null,
  closeCost: null,
  ...over,
});

// Local-midnight epoch ms, matching how the dashboard parses sheet dates
const ts = (y, m, d) => new Date(y, m - 1, d).getTime();

describe('buildEquityCash cash flows', () => {
  it('books premium on the open date and buybacks on the close date', () => {
    const { series, markers, netCash } = buildEquityCash([
      eqTrade({ premiumCollected: 400, closeCost: 150, gainLoss: 250 }),
    ]);
    expect(series).toEqual([
      {
        date: 'Jan 5, 26',
        t: ts(2026, 1, 5),
        pnl: 0,
        cash: 400,
        premium: 400,
        buyback: 0,
        stock: [],
      },
      {
        date: 'Jan 20, 26',
        t: ts(2026, 1, 20),
        pnl: 250,
        cash: 250,
        premium: 0,
        buyback: 150,
        stock: [],
      },
    ]);
    expect(markers).toEqual([]);
    expect(netCash).toBe(250);
  });

  it('counts in-play premium as cash but not as realized P&L', () => {
    const { series, netCash } = buildEquityCash([
      eqTrade({ status: 'IN PLAY', premium: 300, closedOn: null, gainLoss: 120 }),
    ]);
    expect(series).toHaveLength(1);
    expect(series[0]).toMatchObject({ pnl: 0, cash: 300 });
    expect(netCash).toBe(300);
  });
});

describe('buildEquityCash stock legs', () => {
  it('deducts capital deployed on assignment and adds capital received when called', () => {
    const { series, netCash } = buildEquityCash([
      // 2 × 80P assigned: -$16,000 of shares; premium 500, mark-to-market loss -1,200.
      eqTrade({
        status: 'ASSIGNED',
        ticker: 'UBER',
        contracts: 2,
        strike: 80,
        premiumCollected: 500,
        gainLoss: -1200,
        closedOn: 'Feb 12, 26',
      }),
      // 1 × 90C called: +$9,000 of shares; premium 200.
      eqTrade({
        status: 'CALLED',
        ticker: 'UBER',
        contracts: 1,
        strike: 90,
        premiumCollected: 200,
        gainLoss: 200,
        closedOn: 'Mar 20, 26',
      }),
    ]);
    expect(series.map((d) => [d.date, d.pnl, d.cash])).toEqual([
      ['Jan 5, 26', 0, 700],
      ['Feb 12, 26', -1200, -15300],
      ['Mar 20, 26', -1000, -6300],
    ]);
    expect(series[1].stock).toEqual([{ ticker: 'UBER', contracts: 2, amount: -16000 }]);
    expect(netCash).toBe(-6300);
  });
});

describe('buildEquityCash assignment / call-away markers', () => {
  it('builds one marker per date and kind, summing contracts per ticker', () => {
    const { markers } = buildEquityCash([
      eqTrade({
        status: 'ASSIGNED',
        ticker: 'FIG',
        contracts: 5,
        strike: 30,
        closedOn: 'Mar 20, 26',
      }),
      eqTrade({
        status: 'ASSIGNED',
        ticker: 'FIG',
        contracts: 5,
        strike: 25,
        closedOn: 'Mar 20, 26',
      }),
      eqTrade({
        status: 'ASSIGNED',
        ticker: 'TTAN',
        contracts: 2,
        strike: 75,
        closedOn: 'Mar 20, 26',
      }),
      eqTrade({
        status: 'ASSIGNED',
        ticker: 'NU',
        contracts: 5,
        strike: 13,
        closedOn: 'May 15, 26',
      }),
    ]);
    expect(markers).toEqual([
      {
        date: 'Mar 20, 26',
        t: ts(2026, 3, 20),
        kind: 'assigned',
        dx: 0,
        lines: ['Assigned', 'FIG×10, TTAN×2', '-$42.5k'],
      },
      {
        date: 'May 15, 26',
        t: ts(2026, 5, 15),
        kind: 'assigned',
        dx: 0,
        lines: ['Assigned', 'NU×5', '-$6.5k'],
      },
    ]);
  });
});

describe('buildEquityCash same-day markers', () => {
  it('splits a same-day assignment and call-away into two nudged markers', () => {
    const { markers } = buildEquityCash([
      eqTrade({
        status: 'ASSIGNED',
        ticker: 'SNPS',
        contracts: 1,
        strike: 400,
        closedOn: 'Sep 18, 26',
      }),
      eqTrade({
        status: 'CALLED',
        ticker: 'VEEV',
        contracts: 1,
        strike: 250,
        closedOn: 'Sep 18, 26',
      }),
      eqTrade({
        status: 'CALLED',
        ticker: 'VEEV',
        contracts: 1,
        strike: 260,
        closedOn: 'Sep 18, 26',
      }),
    ]);
    expect(markers).toEqual([
      {
        date: 'Sep 18, 26',
        t: ts(2026, 9, 18),
        kind: 'assigned',
        dx: -3,
        lines: ['Assigned', 'SNPS×1', '-$40.0k'],
      },
      {
        date: 'Sep 18, 26',
        t: ts(2026, 9, 18),
        kind: 'called',
        dx: 3,
        lines: ['Called', 'VEEV×2', '+$51.0k'],
      },
    ]);
  });
});

describe('buildEquityCash month ticks', () => {
  it('puts a tick on the 1st of every month inside the series range', () => {
    const { monthTicks } = buildEquityCash([
      eqTrade({ acquired: 'Jan 13, 26', closedOn: 'Apr 1, 26' }),
    ]);
    expect(monthTicks).toEqual([ts(2026, 2, 1), ts(2026, 3, 1), ts(2026, 4, 1)]);
  });

  it('includes the first month when the series starts on the 1st and crosses years', () => {
    const { monthTicks } = buildEquityCash([
      eqTrade({ acquired: 'Dec 1, 25', closedOn: 'Jan 15, 26' }),
    ]);
    expect(monthTicks).toEqual([ts(2025, 12, 1), ts(2026, 1, 1)]);
  });
});

describe('buildEquityCash edge cases', () => {
  it('skips rows without a parseable date and handles an empty book', () => {
    expect(buildEquityCash([])).toEqual({ series: [], markers: [], monthTicks: [], netCash: 0 });
    const { series } = buildEquityCash([
      eqTrade({ acquired: null, closedOn: null, premiumCollected: 100 }),
    ]);
    expect(series).toEqual([]);
  });
});

describe('Equity Curve header', () => {
  it('shows labelled Realized P&L and Net cash totals on the Equity Curve', () => {
    // Fixture cash: in-play premium 683.31 + 208.65, AMZN 435P assigned = -43,500.
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    const text = container.textContent;
    expect(text).toContain('Realized P&L-$2,633.73');
    expect(text).toContain('Net cash-$42,608.04');
  });
});

describe('Exposure & P&L section', () => {
  it('shows In Play before the Equity Curve, ahead of Winners & Losers', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    const text = container.textContent;
    expect(text).not.toContain('Equity & Exposure');
    const order = [
      'Exposure & P&L— open risk and realized P&L over time',
      'Open Positions, Premium & Notional Risk Over Time',
      'Cumulative Realized P&L',
      'Winners & Losers',
    ].map((label) => text.indexOf(label));
    expect(order.every((p) => p >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('Risk Scenarios DTE split', () => {
  it('adds ≤ 270 and > 270 DTE card sets between the cards and the matrix', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    fireEvent.click(within(container).getByRole('button', { name: 'Risk Scenarios' }));
    const text = container.textContent;
    const order = [
      'Drawdown Scenarios',
      'Expiring ≤ 270 DTE',
      'Expiring > 270 DTE',
      'Per-Position by Drawdown',
    ].map((label) => text.indexOf(label));
    expect(order.every((p) => p >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // 6 original cards + 6 per bucket.
    expect(text.match(/−35% Drawdown/g)).toHaveLength(3);
  });
});

describe('In Play split at 270 DTE', () => {
  /** @param {Record<string, unknown>} over */
  const open = (over) => ({
    ...TRADES[0],
    status: 'IN PLAY',
    type: 'Short Put',
    closedOn: null,
    gainLoss: null,
    price: 100,
    contracts: 1,
    ...over,
  });
  const trades = [
    open({ expires: 'Aug 28, 27', strike: 90, premium: 1000, riskLevel: 9000 }),
    open({ expires: 'Aug 29, 27', strike: 80, premium: 2500, riskLevel: 8000 }),
    open({
      expires: 'Jan 21, 28',
      type: 'Covered Call',
      strike: 150,
      premium: 700,
      riskLevel: null,
    }),
  ];

  it('shows header totals and splits Key Metrics into ≤ and > 270 DTE', () => {
    const { container } = render(
      <TradingDashboard tradesData={trades} updatedAt="2026-12-01T12:00:00" />,
    );
    const text = container.textContent;
    expect(text).not.toContain('LEAPS (2028)');
    expect(text).toContain('In Play$4.2k2 short puts · 1 CC');
    expect(text).toContain('Notional Risk$17.0k2 short puts');
    expect(text).toContain(
      'Notional Risk ≤ 270 DTE$9,0001 short put · −35%: $9,000 deployed · $2,500 paper loss',
    );
    expect(text).toContain(
      'Notional Risk > 270 DTE$8,0001 short put · −35%: $8,000 deployed · $1,500 paper loss',
    );
    expect(text).not.toContain('total $17,000');
    expect(text).toContain('2 positions · 1 short put · 1 covered call');
  });

  it('shows header Notional Risk in millions from $1M', () => {
    const big = [open({ expires: 'Aug 28, 27', strike: 90, premium: 1000, riskLevel: 1_029_650 })];
    const { container } = render(
      <TradingDashboard tradesData={big} updatedAt="2026-12-01T12:00:00" />,
    );
    expect(container.textContent).toContain('Notional Risk$1.03M1 short put');
  });
});

describe('P&L by DTE', () => {
  it('shows DTE at open and close charts after By Ticker in P&L Analytics', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    fireEvent.click(within(container).getByRole('button', { name: 'P&L Analytics' }));
    const text = container.textContent;
    const order = [
      'By Ticker',
      'By DTE at Open',
      'By DTE at Close',
      'Short Puts vs Covered Calls',
    ].map((label) => text.indexOf(label));
    expect(order.every((p) => p >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('Header Net Realized P&L', () => {
  it('shows the total in thousands, one decimal', () => {
    const { container } = render(<TradingDashboard tradesData={TRADES} />);
    expect(container.textContent).toContain('Net Realized P&L-$2.6kwin: 66.7% · 3 closed');
  });

  it('rounds rather than truncates', () => {
    const win = { ...TRADES[0], status: 'CLOSED', gainLoss: 114_084.44 };
    const { container } = render(<TradingDashboard tradesData={[win]} />);
    expect(container.textContent).toContain('Net Realized P&L$114.1k');
  });
});

// biome-ignore lint/security/noSecrets: a function name, not a secret
describe('buildInPlayOverTime', () => {
  it('adds premium in play on the open date and removes it on the close date', () => {
    const series = buildInPlayOverTime([
      eqTrade({
        type: 'Short Put',
        premiumCollected: 400,
        closeCost: 150,
        gainLoss: 250,
        capital: 10_000,
      }),
      eqTrade({
        acquired: 'Jan 10, 26',
        expires: 'Mar 20, 26',
        status: 'IN PLAY',
        type: 'Short Put',
        closedOn: null,
        premium: 300,
        riskLevel: 9000,
      }),
    ]);
    expect(series).toEqual([
      { date: 'Jan 5, 26', count: 1, notional: 10_000, premium: 400 },
      { date: 'Jan 10, 26', count: 2, notional: 19_000, premium: 700 },
      { date: 'Jan 20, 26', count: 1, notional: 9000, premium: 300 },
    ]);
  });

  it("counts covered-call premium but not notional, and an expired row's gain when it has no formula", () => {
    const series = buildInPlayOverTime([
      eqTrade({ type: 'Covered Call', premiumCollected: 200, capital: 10_000 }),
      eqTrade({ status: 'EXPIRED', gainLoss: 120 }),
    ]);
    expect(series[0]).toEqual({ date: 'Jan 5, 26', count: 2, notional: 0, premium: 320 });
    expect(series.at(-1)).toEqual({ date: 'Jan 20, 26', count: 0, notional: 0, premium: 0 });
  });
});
