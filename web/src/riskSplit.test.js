import { describe, expect, it } from 'vitest';
import { DRAWDOWNS, inPlaySplit, isNearDte, splitScenarios } from './riskSplit.js';

/** @typedef {import('./riskSplit.js').PutLike} PutLike */

/**
 * @param {Partial<PutLike>} over
 * @returns {PutLike}
 */
const put = (over) => ({
  status: 'IN PLAY',
  type: 'Short Put',
  expires: 'Feb 19, 27',
  strike: 90,
  price: 100,
  contracts: 1,
  riskLevel: 9000,
  ...over,
});

const AS_OF = '2026-12-01';

describe('splitScenarios', () => {
  it('buckets puts at 270 days to expiry (inclusive) and skips everything else', () => {
    const { near, far } = splitScenarios(
      [
        put({ expires: 'Aug 28, 27' }), // 270 DTE → near
        put({ expires: 'Aug 29, 27' }), // 271 DTE → far
        put({ expires: 'Jan 21, 28' }),
        put({ status: 'CLOSED' }),
        put({ type: 'Covered Call' }),
        put({ price: null }),
      ],
      AS_OF,
    );
    expect(near.map((s) => s.drawdown)).toEqual(DRAWDOWNS);
    expect(near[0]?.totalCount).toBe(1);
    expect(far[0]?.totalCount).toBe(2);
  });

  it('counts capital and intrinsic loss of puts ITM at the stressed price', () => {
    const { near } = splitScenarios(
      [put({ strike: 80, contracts: 2, riskLevel: 16_000 }), put({ strike: 50, riskLevel: 5000 })],
      AS_OF,
    );
    const at15 = near.find((s) => s.drawdown === 15);
    expect(at15).toMatchObject({ assignedCount: 0, capital: 0, loss: 0, pctDeployed: 0 });
    const at25 = near.find((s) => s.drawdown === 25);
    expect(at25?.assignedCount).toBe(1);
    expect(at25?.capital).toBe(16_000);
    expect(at25?.loss).toBeCloseTo(1000); // (80 − 75) × 100 × 2
    expect(at25?.pctDeployed).toBeCloseTo((16_000 / 21_000) * 100);
  });
});

describe('splitScenarios drawdowns', () => {
  it('runs only the requested drawdown levels', () => {
    const { near } = splitScenarios([put({ strike: 90 })], AS_OF, 270, [35]);
    expect(near).toEqual([
      {
        drawdown: 35,
        assignedCount: 1,
        totalCount: 1,
        capital: 9000,
        loss: 2500,
        pctDeployed: 100,
      },
    ]);
  });
});

describe('inPlaySplit', () => {
  it('splits open puts and calls at 270 DTE with premium and put notional', () => {
    const { near, far } = inPlaySplit(
      [
        { ...put({ expires: 'Aug 28, 27', strike: 90, riskLevel: 9000 }), premium: 100 },
        { ...put({ type: 'Covered Call', expires: 'Jan 15, 27', riskLevel: null }), premium: 50 },
        { ...put({ expires: 'Aug 29, 27', riskLevel: 20_000 }), premium: 300 },
        { ...put({ status: 'CLOSED' }), premium: 999 },
        { ...put({ expires: null }), premium: 999 },
      ],
      AS_OF,
    );
    expect(near).toEqual({
      positions: 2,
      shortPuts: 1,
      coveredCalls: 1,
      premium: 150,
      notional: 9000,
    });
    expect(far).toEqual({
      positions: 1,
      shortPuts: 1,
      coveredCalls: 0,
      premium: 300,
      notional: 20_000,
    });
  });
});

describe('isNearDte', () => {
  it('counts 270 days to expiry as near and 271 as far', () => {
    expect(isNearDte('Aug 28, 27', AS_OF)).toBe(true);
    expect(isNearDte('Aug 29, 27', AS_OF)).toBe(false);
    expect(isNearDte('Jan 21, 28', AS_OF)).toBe(false);
  });

  it('honours a custom cutoff', () => {
    expect(isNearDte('Feb 19, 27', AS_OF, 30)).toBe(false);
    expect(isNearDte('Feb 19, 27', AS_OF, 90)).toBe(true);
  });

  it('treats a missing or unparseable expiry as near', () => {
    expect(isNearDte(null, AS_OF)).toBe(true);
    expect(isNearDte('not a date', AS_OF)).toBe(true);
  });
});
