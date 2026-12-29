import { ArrowDown, ArrowRight, ArrowUp } from 'lucide-react';
import { FIRST_ARROW_DAY, type Change } from '@shared/measure.mjs';
import { useApp } from '../lib/app';

/** Change arrow with words. `good` says which direction is good news; leave it out when it is neither. */
export function ChangeArrow({ change, good }: { change: Change | null; good?: 'up' | 'down' }) {
  const { day } = useApp();
  if (day < FIRST_ARROW_DAY) return <span className="text-label text-grey">From day {FIRST_ARROW_DAY}</span>;
  if (!change) return <span className="text-label text-grey">Not enough days</span>;
  const Icon = change.direction === 'steady' ? ArrowRight : change.direction === 'up' ? ArrowUp : ArrowDown;
  const tone = change.direction === 'steady' || !good ? 'bg-[#e9edf4] text-slate' : change.direction === good ? 'bg-[#dcf5e6] text-[#0b5a2a]' : 'bg-[#fde3e3] text-[#97191a]';
  return <span className={`tnum inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-label font-semibold ${tone}`}><Icon size={14} strokeWidth={2.6} />{change.direction === 'steady' ? 'steady' : `${Math.abs(Math.round(change.points))} points`}</span>;
}
