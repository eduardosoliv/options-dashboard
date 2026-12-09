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
 * @param {number[]} [drawdowns] in %
 * @returns {RiskSplit}
 */
export function splitScenarios(trades, asOf, nearDte = NEAR_DTE, drawdowns = DRAWDOWNS) {
  const puts = trades.flatMap((t) => {
    const exp = tradeDateToIso(t.expires);
    if (t.status !== 'IN PLAY' || t.type !== 'Short Put' || !t.price || !exp) return [];
    return [{ ...t, exp, dte: daysBetween(asOf, exp) }];
  });
  const near = puts.filter((t) => t.dte <= nearDte);
  const far = puts.filter((t) => t.dte > nearDte);

  return {
    near: drawdowns.map((dd) => scenario(near, dd)),
    far: drawdowns.map((dd) => scenario(far, dd)),
  };
}

/**
 * Whether a trade expiring on `expires` falls in the near bucket (≤ `nearDte`
 * days to expiry). An unparseable expiry counts as near.
 * @param {string | null} expires
 * @param {string} asOf ISO date the days to expiry are counted from
 * @param {number} [nearDte]
 * @returns {boolean}
 */
export function isNearDte(expires, asOf, nearDte = NEAR_DTE) {
  const exp = tradeDateToIso(expires);
  return !exp || daysBetween(asOf, exp) <= nearDte;
}

/**
 * @typedef {{
 *   positions: number,
 *   shortPuts: number,
 *   coveredCalls: number,
 *   premium: number,
 *   notional: number,
 * }} InPlayBucket premium = premium in play; notional = summed risk level (short puts only carry one).
 * @typedef {PutLike & { premium: number | null }} InPlayLike
 */

/**
 * Open positions (puts and covered calls) split at `nearDte` days to expiry, for
 * the header and Key Metrics. Positions without a parseable expiry are skipped.
 * @param {InPlayLike[]} trades
 * @param {string} asOf ISO date the days to expiry are counted from
 * @param {number} [nearDte]
 * @returns {{ near: InPlayBucket, far: InPlayBucket }}
 */
export function inPlaySplit(trades, asOf, nearDte = NEAR_DTE) {
  /** @returns {InPlayBucket} */
  const empty = () => ({ positions: 0, shortPuts: 0, coveredCalls: 0, premium: 0, notional: 0 });
  const near = empty();
  const far = empty();
  for (const t of trades) {
    const exp = tradeDateToIso(t.expires);
    if (t.status !== 'IN PLAY' || !exp) continue;
    const b = daysBetween(asOf, exp) <= nearDte ? near : far;
    b.positions++;
    if (t.type === 'Short Put') b.shortPuts++;
    if (t.type === 'Covered Call') b.coveredCalls++;
    b.premium += t.premium ?? 0;
    b.notional += t.riskLevel ?? 0;
  }
  return { near, far };
}
