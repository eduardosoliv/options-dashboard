// Risk Scenarios split by time to expiry: the same uniform-drawdown stress test
// as the dashboard's cards, run separately on short puts expiring within
// NEAR_DTE days (assignment is a live cash call) and beyond it (rollable, so the
// exposure is mark-to-market rather than cash).

import { daysBetween, tradeDateToIso } from './assignments.js';

/**
 * @typedef {{
 *   status: string,
 *   type: string,
 *   expires: string | null,
 *   strike: number | null,
 *   price: number | null,
 *   contracts: number | null,
 *   riskLevel: number | null,
 * }} PutLike
 * @typedef {{
 *   drawdown: number,
 *   assignedCount: number,
 *   totalCount: number,
 *   capital: number,
 *   loss: number,
 *   pctDeployed: number,
 * }} Scenario capital = strike × 100 × contracts of the puts ITM at the stressed
 *   price; loss = their intrinsic; pctDeployed = capital as % of the bucket's
 *   total risk level (the dashboard's severity measure).
 * @typedef {{ near: Scenario[], far: Scenario[] }} RiskSplit
 */

export const NEAR_DTE = 270;
export const DRAWDOWNS = [15, 25, 35];

/**
 * Same stress test as the dashboard's cards, over one bucket of puts.
 * @param {(PutLike & { dte: number })[]} puts
 * @param {number} dd drawdown in %
 * @returns {Scenario}
 */
function scenario(puts, dd) {
  let assignedCount = 0;
  let capital = 0;
  let loss = 0;
  let risk = 0;
  for (const t of puts) {
    const strike = t.strike ?? 0;
    const n = t.contracts ?? 0;
    risk += t.riskLevel ?? 0;
    const stressed = (t.price ?? 0) * (1 - dd / 100);
    if (stressed < strike) {
      assignedCount++;
      capital += strike * 100 * n;
      loss += (strike - stressed) * 100 * n;
    }
  }
  return {
    drawdown: dd,
    assignedCount,
    totalCount: puts.length,
    capital,
    loss,
    pctDeployed: risk > 0 ? (capital / risk) * 100 : 0,
  };
}

/**
 * @param {PutLike[]} trades
 * @param {string} asOf ISO date the days to expiry are counted from
 * @param {number} [nearDte]
 * @returns {RiskSplit}
 */
export function splitScenarios(trades, asOf, nearDte = NEAR_DTE) {
  const puts = trades.flatMap((t) => {
    const exp = tradeDateToIso(t.expires);
    if (t.status !== 'IN PLAY' || t.type !== 'Short Put' || !t.price || !exp) return [];
    return [{ ...t, exp, dte: daysBetween(asOf, exp) }];
  });
  const near = puts.filter((t) => t.dte <= nearDte);
  const far = puts.filter((t) => t.dte > nearDte);

  return {
    near: DRAWDOWNS.map((dd) => scenario(near, dd)),
    far: DRAWDOWNS.map((dd) => scenario(far, dd)),
  };
}
