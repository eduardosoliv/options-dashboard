import { DollarSign, TrendingDown } from 'lucide-react';

// Same icons as the Short Puts / Covered Calls tabs in the dashboard menu.
const ICONS = { 'Short Put': TrendingDown, 'Covered Call': DollarSign };

/** @param {{ type: string }} props */
export default function TradeType({ type }) {
  const Icon = ICONS[/** @type {keyof typeof ICONS} */ (type)];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {Icon && <Icon size={14} aria-hidden="true" className="shrink-0" />}
      {type}
    </span>
  );
}
