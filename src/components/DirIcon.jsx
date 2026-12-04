import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

/** Arrow for a move: up-right, down-right, or a dash when flat. Colour comes from the parent. */
export default function DirIcon({ dir, size = 14 }) {
  if (dir === 'up') return <ArrowUpRight size={size} aria-hidden="true" />;
  if (dir === 'down') return <ArrowDownRight size={size} aria-hidden="true" />;
  return <Minus size={size} aria-hidden="true" />;
}
