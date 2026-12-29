import { useMark, type Tip } from './Hover';

/** One bar split into parts, for example full price and on sale. Rounded at both ends, 2px gap between the parts. */
export function SplitBar({ parts, height = 18 }: { parts: { key: string; share: number; color: string; tip: Tip; open?: () => void }[]; height?: number }) {
  const mark = useMark();
  const shown = parts.filter((p) => p.share > 0.0005);
  return (
    <div className="flex w-full gap-[2px]" style={{ height }}>
      {shown.map((p, i) => (
        <div key={p.key} {...mark(p.tip, p.open)} className="anim-pop min-w-[3px] transition hover:brightness-95" style={{ flexGrow: p.share, flexBasis: 0, background: p.color, borderRadius: `${i === 0 ? '999px' : '3px'} ${i === shown.length - 1 ? '999px 999px' : '3px 3px'} ${i === 0 ? '999px' : '3px'}` }} />
      ))}
    </div>
  );
}

/** A bar inside a table cell, with its number beside it. The whole cell reacts, so thin bars are easy to hit. */
export function CellBar({ value, color, text, tip, open, max = 1, textWidth = 44 }: { value: number | null; color: string; text: string; tip: Tip; open?: () => void; max?: number; textWidth?: number }) {
  const mark = useMark();
  return (
    <div {...mark(tip, open)} className="flex w-full items-center gap-2 rounded-md py-1">
      <span className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-[#dde4ef]"><span className="anim-bar-h block h-full rounded-full" style={{ width: value === null ? 0 : `${Math.max(value > 0 ? 2 : 0, Math.min(100, (value / max) * 100))}%`, background: color }} /></span>
      <span className="tnum shrink-0 text-right font-semibold text-ink" style={{ width: textWidth }}>{text}</span>
    </div>
  );
}
