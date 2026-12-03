// Realized P&L grouped by days to expiry: when the trade was opened (expiry −
// acquired) and when it was closed (expiry − closed on; 0 for trades that ran
// to expiry, were assigned or called).

import { daysBetween, tradeDateToIso } from './assignments.js';

/**
 * @typedef {{
 *   status: string,
 *   type: string,
 *   acquired: string | null,
 *   expires: string | null,
 *   closedOn: string | null,
 *   gainLoss: number | null,
 * }} ClosedLike
 * @typedef {{ label: string, max: number }} Range upper bound inclusive, in days.
 * @typedef {{
 *   label: string,
 *   pnl: number,
 *   trades: number,
 *   wins: number,
 *   puts: number,
 *   calls: number,
 * }} DteBucket puts / calls = realized P&L from short puts / covered calls.
 */

/** @type {Range[]} */
export const OPEN_RANGES = [
  { label: '0–30', max: 30 },
  { label: '31–60', max: 60 },
  { label: '61–90', max: 90 },
  { label: '91–180', max: 180 },
  { label: '181–270', max: 270 },
  { label: '271–365', max: 365 },
  { label: '366+', max: Number.POSITIVE_INFINITY },
];

/** @type {Range[]} */
export const CLOSE_RANGES = [
  { label: 'Expiry', max: 0 },
  { label: '1–7', max: 7 },
  { label: '8–30', max: 30 },
  { label: '31–60', max: 60 },
  { label: '61–90', max: 90 },
  { label: '91–270', max: 270 },
  { label: '271+', max: Number.POSITIVE_INFINITY },
];

/**
 * @param {ClosedLike[]} trades
 * @param {Range[]} ranges
 * @param {(t: ClosedLike, exp: string) => number | null} dte
 * @returns {DteBucket[]}
 */
function bucket(trades, ranges, dte) {
  /** @type {DteBucket[]} */
  const out = ranges.map((r) => ({
    label: r.label,
    pnl: 0,
    trades: 0,
    wins: 0,
    puts: 0,
    calls: 0,
  }));
  for (const t of trades) {
    const exp = tradeDateToIso(t.expires);
    if (t.status === 'IN PLAY' || !exp) continue;
    const d = dte(t, exp);
    if (d === null) continue;
    const b = out[ranges.findIndex((r) => d <= r.max)];
    if (!b) continue;
    const pl = t.gainLoss ?? 0;
    b.pnl += pl;
    b.trades++;
    if (pl > 0) b.wins++;
    if (t.type === 'Short Put') b.puts += pl;
    if (t.type === 'Covered Call') b.calls += pl;
  }
  return out;
}

/**
 * @param {ClosedLike[]} trades
 * @returns {{ byOpen: DteBucket[], byClose: DteBucket[] }}
 */
export function dtePnL(trades) {
  return {
    byOpen: bucket(trades, OPEN_RANGES, (t, exp) => {
      const opened = tradeDateToIso(t.acquired);
      return opened ? Math.max(0, daysBetween(opened, exp)) : null;
    }),
    byClose: bucket(trades, CLOSE_RANGES, (t, exp) => {
      const closed = tradeDateToIso(t.closedOn) ?? exp;
      return Math.max(0, daysBetween(closed, exp));
    }),
  };
}
