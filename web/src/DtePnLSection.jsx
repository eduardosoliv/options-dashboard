import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dtePnL } from './dtePnL.js';

/**
 * @typedef {import('./dtePnL.js').ClosedLike} ClosedLike
 * @typedef {import('./dtePnL.js').DteBucket} DteBucket
 */

// Same gain / loss hues as the dashboard's By Ticker bars.
const GAIN = '#34d399';
const LOSS = '#fb7185';

/** @param {number} n */
export const fmtUsd = (n) =>
  `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
/** @param {number} n */
const fmtAxis = (n) => `${n < 0 ? '-' : ''}$${(Math.abs(n) / 1000).toFixed(0)}k`;

/** @param {{ b: DteBucket | undefined, unit: string }} props */
function TooltipBody({ b, unit }) {
  if (!b) return null;
  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-900 p-3 font-mono text-xs text-zinc-300">
      <div className="mb-1 font-semibold text-zinc-100">
        {b.label === 'Expiry' ? 'Held to expiry' : `${b.label} ${unit}`}
      </div>
      <div>
        P&L <span className="text-zinc-100">{fmtUsd(b.pnl)}</span>
      </div>
      <div>
        {b.trades} trade{b.trades !== 1 ? 's' : ''}
        {b.trades > 0 &&
          ` · ${((b.wins / b.trades) * 100).toFixed(0)}% win · avg ${fmtUsd(b.pnl / b.trades)}`}
      </div>
      <div>
        Puts {fmtUsd(b.puts)} · Calls {fmtUsd(b.calls)}
      </div>
    </div>
  );
}

/** @param {{ title: string, unit: string, data: DteBucket[] }} props */
function Chart({ title, unit, data }) {
  return (
    <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-4 sm:p-6">
      <div className="text-xs font-mono uppercase tracking-wider text-zinc-500 mb-1">
        Realized P&L
      </div>
      <div className="font-serif text-xl sm:text-2xl font-semibold mb-4">{title}</div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data} margin={{ top: 25, right: 10, left: 0, bottom: 10 }}>
          <CartesianGrid stroke="#27272a" strokeDasharray="2 2" vertical={false} />
          <XAxis dataKey="label" stroke="#71717a" fontSize={10} interval={0} />
          <YAxis stroke="#71717a" fontSize={10} tickFormatter={fmtAxis} />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            content={({ active, label }) =>
              active ? <TooltipBody b={data.find((d) => d.label === label)} unit={unit} /> : null
            }
          />
          <Bar dataKey="pnl" radius={[4, 4, 0, 0]}>
            {data.map((d) => (
              <Cell key={d.label} fill={d.pnl >= 0 ? GAIN : LOSS} />
            ))}
            <LabelList
              dataKey="trades"
              position="top"
              formatter={(v) => (v ? `${v}` : '')}
              style={{ fill: '#a1a1aa', fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div className="mt-2 text-[11px] font-mono text-zinc-500">
        X axis: {unit} · number above each bar: trades
      </div>
    </div>
  );
}

/**
 * Realized P&L by days to expiry at open and at close.
 * @param {{ trades: ClosedLike[] }} props
 */
export default function DtePnLSection({ trades }) {
  const { byOpen, byClose } = useMemo(() => dtePnL(trades), [trades]);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Chart title="By DTE at Open" unit="days to expiry when opened" data={byOpen} />
      <Chart title="By DTE at Close" unit="days to expiry when closed" data={byClose} />
    </div>
  );
}
