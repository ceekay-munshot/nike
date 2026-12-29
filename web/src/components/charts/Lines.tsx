import { useState } from 'react';
import { linePath, pathLength, pickLabels, pieces, scale } from '../../lib/chartMath';
import { shortDate } from '../../lib/format';
import { useSize } from './ChartBase';
import { Marks, useMark, type Tip } from './Hover';

export interface Series { id: string; label: string; color: string; dark: string; values: (number | null)[]; tip: (i: number) => Tip; open?: () => void }

const FEW = 14; // the first two weeks keep this much room, so the line visibly grows to the right

/** Lines over time. Days without a good reading are gaps. Pointing anywhere picks the nearest dot. */
export function Lines({ days, series, min, max, ticks, format, height = 280, upsideDown = false, names = false, growing, label }: { days: string[]; series: Series[]; min: number; max: number; ticks: number[]; format: (n: number) => string; height?: number; upsideDown?: boolean; names?: boolean; growing?: string; label: string }) {
  const { ref, width } = useSize<HTMLDivElement>();
  const mark = useMark();
  const [lit, setLit] = useState<string | null>(null);
  const top = 12, bottom = 28;
  const left = 12 + Math.max(...ticks.map((t) => format(t).length)) * 7.5;
  const nameRoom = names && width > 420 ? 128 : 12;
  const slots = Math.max(days.length, FEW);
  const x = (i: number) => left + 8 + (i / Math.max(1, slots - 1)) * (width - left - 8 - nameRoom);
  const y = upsideDown ? scale(min, max, top, height - bottom) : scale(min, max, height - bottom, top);
  const n = days.length;
  const few = n <= FEW;
  const every = pickLabels(n, Math.max(2, Math.min(6, Math.floor((width - left) / 74))), x(1) - x(0));
  const half = (x(1) - x(0)) / 2;
  // every day is cut into zones, one per dot, so the nearest dot always answers. Dots on the same spot answer together.
  const zones = days.flatMap((_, i) => {
    const here = series.filter((s) => s.values[i] !== null).map((s) => ({ s, y: y(s.values[i]!) })).sort((a, b) => a.y - b.y);
    const spots: { y: number; list: Series[] }[] = [];
    for (const h of here) { const last = spots[spots.length - 1]; if (last && Math.abs(last.y - h.y) < 0.6) last.list.push(h.s); else spots.push({ y: h.y, list: [h.s] }); }
    return spots.map((spot, k) => ({ i, ...spot, from: k ? (spots[k - 1].y + spot.y) / 2 : 0, to: k < spots.length - 1 ? (spots[k + 1].y + spot.y) / 2 : height - bottom + 6 }));
  });
  const dots = x(1) - x(0) >= 20; // with many days the dots would hide the line
  const endNames = nameRoom > 12 ? spread(series.map((s) => { const i = lastKnown(s.values); return i < 0 || i < n - 3 ? null : { s, i, y: y(s.values[i]!) }; }).filter((e): e is NonNullable<typeof e> => !!e), top + 4, height - bottom) : [];
  return (
    <Marks label={label}>
      <div ref={ref} className="relative w-full min-w-0" onPointerLeave={() => setLit(null)}>
        <svg width={width} height={height} className="block">
          {ticks.map((t) => <g key={t}><line x1={left} x2={width - nameRoom + 6} y1={y(t)} y2={y(t)} stroke="#e8edf5" /><text x={left - 8} y={y(t) + 4} textAnchor="end" className="tnum" fontSize={12} fill="#5b667a">{format(t)}</text></g>)}
          {every.map((i) => <text key={i} x={x(i)} y={height - 8} textAnchor={i === 0 ? 'start' : i === n - 1 && nameRoom <= 12 && !few ? 'end' : 'middle'} dx={i === 0 ? -8 : i === n - 1 && nameRoom <= 12 && !few ? 6 : 0} fontSize={12} fill="#5b667a">{shortDate(days[i])}</text>)}
          {[...series].sort((a, b) => Number(a.id === lit) - Number(b.id === lit)).map((s) => {
            const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v)] as [number, number]));
            const quiet = lit !== null && lit !== s.id;
            return (
              <g key={s.id} opacity={quiet ? 0.22 : 1} style={{ transition: 'opacity .15s' }}>
                {pieces(pts).map((p, k) => (p.length > 1 ? <path key={k} d={linePath(p)} fill="none" stroke={s.color} strokeWidth={lit === s.id ? 3 : 2} strokeLinejoin="round" strokeLinecap="round" className="anim-line" style={{ ['--dash' as string]: pathLength(p) }} /> : null))}
                {pts.map((p, i) => {
                  if (!p) return null;
                  const alone = !pts[i - 1] && !pts[i + 1];
                  if (!dots && !alone && i !== lastKnown(s.values)) return null;
                  const same = n <= 3 ? series.filter((o) => o.values[i] !== null && Math.abs(y(o.values[i]!) - p[1]) < 5) : [s];
                  return <circle key={i} cx={p[0] + (same.indexOf(s) * 11)} cy={p[1]} r={n <= 3 ? 5.5 : 4} fill={s.color} stroke="#fff" strokeWidth={2} className="anim-pop" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />;
                })}
              </g>
            );
          })}
          {endNames.map((e) => (
            <g key={e.s.id} opacity={lit !== null && lit !== e.s.id ? 0.3 : 1} style={{ transition: 'opacity .15s' }}>
              {Math.abs(e.at - e.y) > 3 && !few && <line x1={x(e.i) + 7} y1={e.y} x2={x(e.i) + 14} y2={e.at} stroke="#b9c4d6" />}
              {!few && <circle cx={x(e.i) + 18} cy={e.at} r={3.5} fill={e.s.color} />}
              <text x={few ? x(e.i) + 12 : x(e.i) + 25} y={e.at + 4} fontSize={12} fontWeight={500} fill="#14213d" stroke="#fff" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">{e.s.label}</text>
            </g>
          ))}
          {zones.map((z) => {
            const s = z.list[0];
            const tip = (): Tip => { const t = s.tip(z.i); return z.list.length < 2 ? t : { ...t, title: z.list.length === series.length && series.length > 1 ? 'Same for all' : 'Same number', store: undefined, photo: t.photo, rows: z.list.map((o) => ({ label: o.label, value: format(o.values[z.i]!), color: o.color })) }; };
            const m = mark(tip, s.open);
            return <rect key={`${z.i}-${s.id}`} {...m} aria-label={`${z.list.map((o) => o.label).join(', ')}, ${shortDate(days[z.i])}: ${format(s.values[z.i]!)}`} x={x(z.i) - (z.i ? half : Math.min(half, 14))} y={z.from} width={half * 2} height={Math.max(2, z.to - z.from)} fill="transparent"
              onPointerEnter={(e) => { setLit(s.id); m.onPointerEnter?.(e); }} onFocus={(e) => { setLit(s.id); m.onFocus?.(e); }} onBlur={(e) => { setLit(null); m.onBlur?.(e); }} />;
          })}
        </svg>
        {growing && few && n < 8 && width > 230 && <div className="pointer-events-none absolute flex items-center" style={{ left: x(n - 1) + (nameRoom > 12 ? 140 : n === 1 && series.length > 2 ? series.length * 11 + 16 : 26), right: 4, top, bottom }}><span className="rounded-lg bg-soft px-3 py-2 text-label text-slate">{growing}</span></div>}
      </div>
    </Marks>
  );
}
/** Last day with a value, or -1. */
const lastKnown = (v: (number | null)[]) => { for (let i = v.length - 1; i >= 0; i--) if (v[i] !== null) return i; return -1; };
/** Moves names apart so they never sit on top of each other. */
function spread<T extends { y: number }>(list: T[], top: number, bottom: number): (T & { at: number })[] {
  const gap = 16;
  const out = [...list].sort((a, b) => a.y - b.y).map((e) => ({ ...e, at: e.y }));
  for (let i = 1; i < out.length; i++) out[i].at = Math.max(out[i].at, out[i - 1].at + gap);
  if (out.length && out[out.length - 1].at > bottom) { out[out.length - 1].at = bottom; for (let i = out.length - 2; i >= 0; i--) out[i].at = Math.min(out[i].at, out[i + 1].at - gap); }
  if (out.length && out[0].at < top) { out[0].at = top; for (let i = 1; i < out.length; i++) out[i].at = Math.max(out[i].at, out[i - 1].at + gap); }
  return out;
}
