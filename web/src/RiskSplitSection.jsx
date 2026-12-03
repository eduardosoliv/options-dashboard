import { TrendingDown } from 'lucide-react';
import { useMemo } from 'react';
import { NEAR_DTE, splitScenarios } from './riskSplit.js';

/**
 * @typedef {import('./riskSplit.js').PutLike} PutLike
 * @typedef {import('./riskSplit.js').Scenario} Scenario
 * @typedef {import('./riskSplit.js').StepIn} StepIn
 */

// Same severity bands and accents as the dashboard's drawdown cards.
const ACCENTS = {
  safe: {
    border: 'border-emerald-800/40',
    bg: 'bg-emerald-900/10',
    num: 'text-emerald-400',
    label: 'text-emerald-500/80',
  },
  mixed: {
    border: 'border-amber-800/40',
    bg: 'bg-amber-900/10',
    num: 'text-amber-400',
    label: 'text-amber-500/80',
  },
  warn: {
    border: 'border-orange-800/40',
    bg: 'bg-orange-900/10',
    num: 'text-orange-400',
    label: 'text-orange-500/80',
  },
  danger: {
    border: 'border-rose-800/40',
    bg: 'bg-rose-900/15',
    num: 'text-rose-400',
    label: 'text-rose-500/80',
  },
  critical: {
    border: 'border-red-700/60',
    bg: 'bg-red-900/20',
    num: 'text-red-400',
    label: 'text-red-500/80',
  },
};

/**
 * @param {Scenario} s
 * @returns {keyof typeof ACCENTS}
 */
export function severity(s) {
  if (s.assignedCount === 0) return 'safe';
  if (s.pctDeployed < 25) return 'mixed';
  if (s.pctDeployed < 50) return 'warn';
  if (s.pctDeployed < 80) return 'danger';
  return 'critical';
}

/** @param {number} n */
const usd = (n) => `$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

/** @param {string} month YYYY-MM → 'Apr 2027' */
const monthLabel = (month) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** @param {{ s: Scenario }} props */
function Card({ s }) {
  const a = ACCENTS[severity(s)];
  return (
    <div className={`${a.border} ${a.bg} border rounded-xl p-5`}>
      <div className="flex items-center justify-between mb-3">
        <div className={`text-xs font-mono uppercase tracking-wider ${a.label}`}>
          −{s.drawdown}% Drawdown
        </div>
        <TrendingDown size={14} className={a.num} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1">
            Capital Deployed
          </div>
          <div className={`font-serif text-3xl font-bold num ${a.num}`}>{usd(s.capital)}</div>
        </div>
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1">
            Paper Loss
          </div>
          <div
            className={`font-serif text-3xl font-bold num ${s.loss > 0 ? 'text-rose-400' : 'text-zinc-400'}`}
          >
            {usd(s.loss)}
          </div>
        </div>
      </div>
      <div className="text-xs font-mono text-zinc-500 mt-2 leading-relaxed">
        <span className={`${a.num} font-semibold`}>{s.assignedCount}</span>
        <span className="text-zinc-600"> / {s.totalCount}</span>
        <span className="ml-1">assigned</span>
      </div>
    </div>
  );
}

/**
 * @param {{ title: string, note: string, scenarios: Scenario[], children?: import('react').ReactNode }} props
 */
function Bucket({ title, note, scenarios, children }) {
  return (
    <div className="space-y-3">
      <div>
        <div className="font-serif text-xl sm:text-2xl font-semibold">{title}</div>
        <div className="text-xs text-zinc-500 mt-1 font-mono">{note}</div>
        {children}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {scenarios.map((s) => (
          <Card key={s.drawdown} s={s} />
        ))}
      </div>
    </div>
  );
}

/** @param {{ stepIns: StepIn[] }} props */
function StepIns({ stepIns }) {
  if (stepIns.length === 0) return null;
  return (
    <div className="text-xs text-zinc-400 mt-2 font-mono">
      Moving into ≤ {NEAR_DTE} DTE:{' '}
      {stepIns.map((s, i) => (
        <span key={s.month}>
          {i > 0 && <span className="text-zinc-600"> · </span>}
          <span className="text-zinc-300">{monthLabel(s.month)}</span> {usd(s.capital)}
        </span>
      ))}
    </div>
  );
}

/**
 * The drawdown cards split at NEAR_DTE days to expiry.
 * @param {{ trades: PutLike[], asOf: string }} props asOf: ISO date DTE is counted from
 */
export default function RiskSplitSection({ trades, asOf }) {
  const { near, far, stepIns } = useMemo(() => splitScenarios(trades, asOf), [trades, asOf]);
  return (
    <div className="space-y-8">
      <Bucket
        title={`Expiring ≤ ${NEAR_DTE} DTE`}
        note="Assignment is a near-term cash call: capital deployed is what you would need to buy the shares."
        scenarios={near}
      />
      <Bucket
        title={`Expiring > ${NEAR_DTE} DTE`}
        note="Early assignment is unlikely and these can be rolled: capital deployed is strike exposure, not a cash call; paper loss still counts."
        scenarios={far}
      >
        <StepIns stepIns={stepIns} />
      </Bucket>
    </div>
  );
}
