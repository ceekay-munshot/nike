import type { CSSProperties, ReactNode } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, CircleCheck, CircleX, Clock, ListChecks, MinusCircle, Sparkles, type LucideIcon } from 'lucide-react';
import type { By } from '../../types';
import { useMark, type Tip } from '../charts/Hover';

export type ToneName = 'good' | 'bad' | 'steady' | 'none';
/** Good, bad, steady and "no comparison yet". Always with an icon and words, never colour alone. */
export const TONES: Record<ToneName, { bg: string; ink: string; soft: string; word: string; icon: LucideIcon }> = {
  good: { bg: '#0a8f1f', ink: '#0b5a2a', soft: '#dcf5e6', word: 'Good', icon: CircleCheck },
  bad: { bg: '#cf2f30', ink: '#97191a', soft: '#fde3e3', word: 'Bad', icon: CircleX },
  steady: { bg: '#5b667a', ink: '#3a465c', soft: '#e9edf4', word: 'Steady', icon: MinusCircle },
  none: { bg: '#1b5fb5', ink: '#134a90', soft: '#dfeafb', word: '', icon: Clock },
};
export const ARROWS = { up: ArrowUp, down: ArrowDown, steady: ArrowRight };

/** A small arrow beside a weekly number. `good` says which direction is good news; without it the arrow stays grey. */
export function MiniArrow({ direction, text, good }: { direction: 'up' | 'down' | 'steady'; text?: string; good?: 'up' | 'down' }) {
  const Icon = ARROWS[direction]; const tone = direction === 'steady' || !good ? TONES.steady : direction === good ? TONES.good : TONES.bad;
  return <span className="tnum relative inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-label font-semibold" style={{ background: tone.soft, color: tone.ink }}><Icon size={13} strokeWidth={2.6} />{direction === 'steady' ? <span className="sr-only">steady</span> : text}</span>;
}
export const WrittenBy = ({ by }: { by: By }) => <p className="mt-3 flex items-center gap-1.5 text-label text-grey">{by === 'ai' ? <Sparkles size={14} /> : <ListChecks size={14} />}{by === 'ai' ? 'Written by AI, numbers checked' : 'Written by fixed rules'}</p>;

/** Any content with a hover box and a click. */
export function Mark({ tip, open, className = '', style, children }: { tip: Tip; open?: () => void; className?: string; style?: CSSProperties; children: ReactNode }) {
  const mark = useMark();
  return <div {...mark(tip, open)} style={style} className={`rounded-md ${className}`}>{children}</div>;
}
