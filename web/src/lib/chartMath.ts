export function niceTicks(max: number, count = 4): number[] {
  if (!isFinite(max) || max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let t = 0; t <= Math.ceil(max / step) * step + step / 2; t += step) out.push(Math.round(t * 1e6) / 1e6);
  return out;
}
export const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);
/** Few date labels: at most `most`, evenly spread, always with the newest day, and never closer than `room` pixels. */
export function pickLabels(n: number, most: number, dayWidth = Infinity, room = 56): number[] {
  if (n <= 0) return [];
  const apart = Math.max(1, Math.ceil(room / dayWidth));
  if (most <= 3 && n > most) return n - 1 >= apart ? [0, n - 1] : [n - 1];
  const step = Math.max(n <= most ? 1 : Math.ceil((n - 1) / (most - 1)), apart);
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i -= step) out.unshift(i);
  return out;
}
/** Splits a row of values into pieces without gaps, so a line never crosses a day without data. */
export function pieces(points: ([number, number] | null)[]): [number, number][][] {
  const out: [number, number][][] = [];
  let now: [number, number][] = [];
  for (const p of points) { if (p) now.push(p); else if (now.length) { out.push(now); now = []; } }
  if (now.length) out.push(now);
  return out;
}
export const linePath = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
export const pathLength = (pts: [number, number][]) => Math.ceil(pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0)) + 10;
