import { niceTicks, scale } from '../../lib/chartMath';
import { useSize } from './ChartBase';
import { Marks, useMark, type Tip } from './Hover';

export interface ColumnBar { id: string; value: number | null; color: string; text?: string; tip: Tip; open?: () => void }
export interface ColumnGroup { label: string[]; bars: ColumnBar[] }

/** Side-by-side bars standing up. Numbers on top when there is room; never two scales. */
export function Columns({ groups, height = 300, format, max, stacked = false, everyLabel = 1, label, empty = 'No number' }: { groups: ColumnGroup[]; height?: number; format: (n: number) => string; max?: number; stacked?: boolean; everyLabel?: number; label: string; empty?: string }) {
  const { ref, width } = useSize<HTMLDivElement>();
  const mark = useMark();
  // Names that do not fit side by side: first drop the second line, then keep only the last word ("Week 9" becomes "9").
  const room = (width - 50) / Math.max(1, groups.length), long = (k: number) => Math.max(0, ...groups.map((g) => (g.label[k] ?? '').length)) * 6.6;
  const words = everyLabel > 1 ? groups.map((g) => g.label) : groups.map((g) => (g.label.every((_, k) => long(k) <= room) ? g.label : long(0) <= room ? [g.label[0]] : /\d$/.test(g.label[0]) ? [g.label[0].split(' ').pop()!] : g.label));
  const lines = Math.max(1, ...words.map((w) => w.length));
  const top = 24, bottom = 10 + lines * 16, left = 44, right = 6;
  const totals = groups.map((g) => (stacked ? g.bars.reduce((s, b) => s + (b.value || 0), 0) : Math.max(0, ...g.bars.map((b) => b.value || 0))));
  const ticks = niceTicks(max ?? Math.max(...totals, 0.0001), 4);
  const y = scale(0, ticks[ticks.length - 1], height - bottom, top);
  const step = (width - left - right) / Math.max(1, groups.length);
  const perGroup = stacked ? 1 : Math.max(1, ...groups.map((g) => g.bars.length));
  const bar = Math.min(groups.length <= 3 ? 84 : 40, Math.max(3, (step * (step < 30 ? 0.8 : 0.66) - (perGroup - 1) * 3) / perGroup));
  const base = y(0);
  const every = everyLabel > 1 ? Math.max(everyLabel, Math.ceil(52 / step)) : 1; // dates: fewer of them when the chart is narrow
  const edge = (mid: number, l: string) => mid + l.length * 3.6 > width; // a long last label ends at the border instead of being cut
  const shape = (x: number, w: number, yTop: number, yBase: number) => { const r = Math.min(4, w / 2, Math.max(0, yBase - yTop)); return `M${x} ${yBase}V${yTop + r}Q${x} ${yTop} ${x + r} ${yTop}H${x + w - r}Q${x + w} ${yTop} ${x + w} ${yTop + r}V${yBase}Z`; };
  return (
    <Marks label={label}>
      <div ref={ref} className="w-full min-w-0">
        <svg width={width} height={height} className="block" aria-hidden={false}>
          {ticks.map((t) => <g key={t}><line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke={t ? '#e8edf5' : '#b9c4d6'} /><text x={left - 8} y={y(t) + 4} textAnchor="end" className="tnum" fontSize={12} fill="#5b667a">{format(t)}</text></g>)}
          {groups.map((g, i) => {
            const mid = left + step * (i + 0.5);
            const total = perGroup * bar + (perGroup - 1) * 3;
            let foot = base;
            const none = !stacked && g.bars.length > 1 && g.bars.every((b) => b.value === null); // one note for the whole group
            return (
              <g key={g.label.join(' ') + i}>
                {g.bars.map((b, k) => {
                  const x = stacked ? mid - bar / 2 : mid - total / 2 + k * (bar + 3);
                  const h = b.value === null ? 0 : base - y(b.value);
                  const yTop = stacked ? foot - h : base - h;
                  const yBase = stacked ? foot : base;
                  if (stacked && h > 0) foot = yTop - 2;
                  if (stacked && !h) return null;
                  return (
                    <g key={b.id} {...mark(b.tip, b.open)}>
                      <rect x={stacked ? mid - step / 2 : x - 1.5} y={stacked ? yTop : top - 20} width={stacked ? step : bar + 3} height={stacked ? h : base - top + 20} fill="transparent" />
                      {b.value !== null && <path d={shape(x, bar, Math.min(yTop, yBase - (b.value > 0 ? 2 : 0)), yBase)} fill={b.color} className="anim-bar-v" />}
                      {!stacked && !none && b.text && bar >= 26 && <text x={x + bar / 2} y={b.value === null ? base - 8 : yTop - 7} textAnchor="middle" className="tnum" fontSize={b.value === null ? 12 : 14} fontWeight={b.value === null ? 400 : 700} fill={b.value === null ? '#5b667a' : '#14213d'}>{b.value === null ? empty : b.text}</text>}
                    </g>
                  );
                })}
                {none && <text x={mid} y={base - 10} textAnchor="middle" fontSize={12} fill="#5b667a">{empty}</text>}
                {(groups.length - 1 - i) % every === 0 && words[i].map((l, k) => <text key={l} x={edge(mid, l) ? width - 1 : mid} y={height - bottom + 20 + k * 16} textAnchor={edge(mid, l) ? 'end' : 'middle'} fontSize={12} fill={k ? '#5b667a' : '#3a465c'} fontWeight={k ? 400 : 500}>{l}</text>)}
              </g>
            );
          })}
        </svg>
      </div>
    </Marks>
  );
}
