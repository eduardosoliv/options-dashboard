import { ArrowDown, ArrowUp } from 'lucide-react';

/**
 * Header cell for the column a fixed-order table is sorted by: amber, with an
 * arrow for the direction (`asc` ↑ earliest / smallest first, `desc` ↓).
 * @param {{ label: string, dir?: 'asc' | 'desc', right?: boolean }} props
 */
export default function SortedTh({ label, dir = 'asc', right = false }) {
  const Arrow = dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th
      className={`px-3 py-3 ${right ? 'text-right' : 'text-left'} text-amber-400`}
      aria-sort={dir === 'asc' ? 'ascending' : 'descending'}
    >
      <span className="inline-flex items-center gap-1">
        {label} <Arrow size={10} aria-hidden="true" />
      </span>
    </th>
  );
}
