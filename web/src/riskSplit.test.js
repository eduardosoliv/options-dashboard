import { describe, expect, it } from 'vitest';
import { DRAWDOWNS, splitScenarios } from './riskSplit.js';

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

  it('sums long-dated strike exposure by the month it crosses into the near bucket', () => {
    const { stepIns } = splitScenarios(
      [
        put({ expires: 'Jan 21, 28', strike: 100 }),
        put({ expires: 'Jan 21, 28', strike: 50, contracts: 2 }),
        put({ expires: 'Dec 15, 28', strike: 10 }),
        put({ expires: 'Jan 15, 27' }), // already near
      ],
      AS_OF,
    );
    expect(stepIns).toEqual([
      { month: '2027-04', capital: 20_000 },
      { month: '2028-03', capital: 1000 },
    ]);
  });
});
