import { describe, expect, it } from 'vitest';
import { CLOSE_RANGES, dtePnL, OPEN_RANGES } from './dtePnL.js';

/** @typedef {import('./dtePnL.js').ClosedLike} ClosedLike */

/**
 * @param {Partial<ClosedLike>} over
 * @returns {ClosedLike}
 */
const trade = (over) => ({
  status: 'CLOSED',
  type: 'Short Put',
  acquired: 'Jan 1, 26',
  expires: 'Mar 2, 26', // 60 days after open
  closedOn: 'Feb 20, 26', // 10 days before expiry
  gainLoss: 100,
  ...over,
});

/**
 * @param {import('./dtePnL.js').DteBucket[]} buckets
 * @param {string} label
 */
const at = (buckets, label) => buckets.find((b) => b.label === label);

describe('dtePnL', () => {
  it('returns every range in order, empty ones included', () => {
    const { byOpen, byClose } = dtePnL([]);
    expect(byOpen.map((b) => b.label)).toEqual(OPEN_RANGES.map((r) => r.label));
    expect(byClose.map((b) => b.label)).toEqual(CLOSE_RANGES.map((r) => r.label));
    expect(byOpen.every((b) => b.trades === 0 && b.pnl === 0)).toBe(true);
  });

  it('buckets by DTE at open with inclusive upper bounds', () => {
    const { byOpen } = dtePnL([
      trade({}),
      trade({ expires: 'Mar 3, 26', closedOn: 'Mar 1, 26', gainLoss: -40, type: 'Covered Call' }),
      trade({ acquired: 'Jan 1, 26', expires: 'Jan 21, 28', closedOn: 'Nov 1, 26', gainLoss: 500 }),
    ]);
    expect(at(byOpen, '31–60')).toEqual({
      label: '31–60',
      pnl: 100,
      trades: 1,
      wins: 1,
      puts: 100,
      calls: 0,
    });
    expect(at(byOpen, '61–90')).toEqual({
      label: '61–90',
      pnl: -40,
      trades: 1,
      wins: 0,
      puts: 0,
      calls: -40,
    });
    expect(at(byOpen, '366+')?.pnl).toBe(500);
  });

  it('puts expired, assigned and closed-at-expiry trades in Expiry, and skips open ones', () => {
    const { byClose } = dtePnL([
      trade({}),
      trade({ status: 'EXPIRED', closedOn: null, gainLoss: 50 }),
      trade({ status: 'ASSIGNED', closedOn: 'Mar 2, 26', gainLoss: -300 }),
      trade({ closedOn: 'Mar 4, 26', gainLoss: 20 }), // booked after expiry
      trade({ status: 'IN PLAY', gainLoss: null }),
    ]);
    expect(at(byClose, 'Expiry')).toMatchObject({ trades: 3, pnl: -230, wins: 2 });
    expect(at(byClose, '8–30')).toMatchObject({ trades: 1, pnl: 100 });
    expect(byClose.reduce((n, b) => n + b.trades, 0)).toBe(4);
  });
});
