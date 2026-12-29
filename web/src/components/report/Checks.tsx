import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, CircleSlash, FileText, Percent, Ruler, Search, Tag, Trophy, type LucideIcon } from 'lucide-react';
import { LABEL_WEEKS, LEAST_COMPARED, labelCheck } from '@shared/measure.mjs';
import type { ResultRow } from '../../types';
import { GROUP } from '../../lib/brand';
import { growing, useApp } from '../../lib/app';
import { niceTicks } from '../../lib/chartMath';
import { useFiles } from '../../lib/data';
import { longDate } from '../../lib/format';
import { useReportFiles } from '../../lib/report';
import { groupLegend } from '../Filters';
import { CellBar } from '../charts/Bars';
import { Legend } from '../charts/ChartBase';
import { Marks, useMark } from '../charts/Hover';
import { Lines } from '../charts/Lines';
import { Badge, Card, CardHeader, Empty } from '../ui/Card';
import { TONES } from './bits';

/** Three checks from outside our own numbers. None of them proves sales, and none of them changes an answer. */
export function OutsideChecks() {
  return <div className="grid items-stretch gap-4 lg:grid-cols-2 xl:grid-cols-3"><LabelCheck /><Results /><Searches /></div>;
}

const SIGNS: { id: 'discount' | 'place' | 'sizes'; name: string; icon: LucideIcon; how: string }[] = [
  { id: 'discount', name: 'Discounts', icon: Percent, how: 'Together = a higher label and a smaller discount, a lower label and a bigger discount, or both about the same.' },
  { id: 'place', name: 'Best-seller page', icon: Trophy, how: "Together = a higher label and a better place on Foot Locker's page, the other way round, or both about the same." },
  { id: 'sizes', name: 'Sizes in stock', icon: Ruler, how: 'Together = a higher label and fewer sizes left, a lower label and more sizes left, or both about the same.' },
];
function LabelCheck() {
  const { files, start, date } = useReportFiles();
  const mark = useMark();
  const c = labelCheck({ ...files, start, date });
  return (
    <Card>
      <CardHeader icon={Tag} title="Do our signs move like the labels?" line={c.ready ? 'Weeks in which a sign and "Bought in 7 days" moved together' : 'Week by week, against "Bought in 7 days"'} />
      {c.ready ? <Marks label="Signs that moved together with the labels" className="space-y-3">
        {SIGNS.map((s) => { const x = c.signs[s.id]; const I = s.icon; return (
          <div key={s.id}><div className="mb-0.5 flex items-center gap-1.5 text-text font-semibold"><I size={15} className="text-grey" />{s.name}</div>
            <CellBar value={x.of ? x.together / x.of : null} color="#1b5fb5" text={x.of ? `${x.together} of ${x.of}` : '–'} textWidth={72} tip={{ title: s.name, color: '#134a90', value: x.of ? `Moved together in ${x.together} of ${x.of} weeks` : 'Nothing to compare', date: `Until ${longDate(date)}`, meaning: s.how }} /></div>
        ); })}
      </Marks> : <div className="flex flex-1 flex-col justify-center">
        <p className="text-title font-bold text-ink">Collecting: week {c.week} of {LABEL_WEEKS}</p>
        <Marks label="Weeks collected" className="mt-3 flex gap-1.5">{Array.from({ length: LABEL_WEEKS }, (_, i) => { const word = i < c.finished ? 'finished' : i + 1 === c.week ? 'running now' : 'still to come'; return <span key={i} {...mark({ title: `Week ${i + 1}`, color: '#134a90', value: word[0].toUpperCase() + word.slice(1), date: `Read on ${longDate(date)}`, rows: [{ label: 'Comparisons so far', value: `${c.compared} of ${LEAST_COMPARED} needed` }] })} className={`tnum grid h-9 min-w-0 flex-1 place-items-center rounded-lg text-label font-semibold ${i < c.finished ? 'bg-brand text-white' : i + 1 === c.week ? 'border-2 border-brand bg-[#dfeafb] text-[#134a90]' : 'bg-[#e9edf4] text-grey'}`}>{i + 1}</span>; })}</Marks>
        <p className="mt-3 text-text text-slate">No conclusion before {LABEL_WEEKS} finished weeks and {LEAST_COMPARED} comparisons.</p>
      </div>}
      <p className="mt-auto pt-3 text-label text-grey">{c.ready ? 'One shoe at one store in one week counts as one. This does not prove sales.' : 'We will compare the labels with discounts, the best-seller page and sizes. That will not prove sales.'}</p>
    </Card>
  );
}

const millions = (n: number) => `$${n.toLocaleString('en-US')} million`;
function Results() {
  const { data } = useFiles('nike-results');
  const mark = useMark();
  const file = data['nike-results']; const q = file?.quarters[0], before = file?.quarters[1];
  if (!q) return <Card><CardHeader icon={FileText} title="What does Nike itself report?" /><Empty icon={FileText}>{file?.warning ? "Nike's page could not be read." : 'Not read yet.'}</Empty></Card>;
  const most = Math.max(20, ...q.rows.map((r) => Math.abs(r.change ?? 0)));
  const old = (r: ResultRow) => before?.rows.find((x) => x.id === r.id)?.change ?? null;
  const sign = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}%`;
  return (
    <Card>
      <CardHeader icon={FileText} title="What does Nike itself report?" line={`3 months to ${longDate(q.end)}, against a year earlier`} right={file.warning ? <Badge tone="gold"><AlertTriangle size={13} />Old numbers</Badge> : undefined} />
      <Marks label="Nike's official results" className="space-y-1">
        {q.rows.map((r) => {
          const tone = TONES[r.change === null ? 'none' : r.change > 0 ? 'good' : r.change < 0 ? 'bad' : 'steady']; const Icon = !r.change ? ArrowRight : r.change > 0 ? ArrowUp : ArrowDown; const share = (Math.abs(r.change ?? 0) / most) * 50; const o = old(r);
          return (
            <div key={r.id} {...mark({ title: r.label, color: tone.ink, store: 'Nike official results', value: r.change === null ? 'Not printed in this release' : `${sign(r.change)} against a year earlier`, date: `3 months to ${longDate(q.end)}`, rows: [...(r.now !== null && r.before !== null ? [{ label: 'This year', value: millions(r.now) }, { label: 'A year earlier', value: millions(r.before) }] : []), ...(o !== null && before ? [{ label: `3 months to ${longDate(before.end)}`, value: sign(o) }] : [])], meaning: r.now === null && r.change !== null ? 'Nike gives only the percentage here.' : undefined })} className="flex items-center gap-2 rounded-lg bg-rowB px-2 py-1.5">
              <span className="w-[116px] shrink-0 text-label font-medium leading-4 text-ink sm:w-[132px]">{r.label}</span>
              <span className="relative h-3.5 min-w-0 flex-1"><span className="absolute inset-y-[-3px] left-1/2 w-px bg-[#8b97ab]" /><span className="absolute inset-y-0 rounded-[4px]" style={{ background: tone.bg, width: `${share}%`, ...((r.change ?? 0) < 0 ? { right: '50%' } : { left: '50%' }) }} /></span>
              <span className="tnum inline-flex w-[52px] shrink-0 items-center justify-end gap-0.5 text-text font-bold" style={{ color: tone.ink }}>{r.change === null ? '–' : <><Icon size={13} strokeWidth={2.6} />{Math.abs(r.change)}%</>}</span>
            </div>
          );
        })}
      </Marks>
      <p className="mt-auto pt-3 text-label text-grey">{file.warning ? `Nike's page could not be checked, so these are the last good numbers. ` : ''}Nike does not publish sales per shoe. <a href={q.url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">Open the release</a></p>
    </Card>
  );
}

function Searches() {
  const { products, day } = useApp();
  const { data } = useFiles('google');
  const t = data.google?.trends;
  const families = products.families.filter((f) => !f.familyLevelOnly);
  if (!t) return <Card><CardHeader icon={Search} title="Are people searching for them?" line="Google searches, United States" /><Empty icon={CircleSlash} className="!py-8">{data.google?.connected ? 'No search reading yet.' : 'Not connected. This check needs a Google search key.'}</Empty></Card>;
  const known = families.filter((f) => t.weeks.some((w) => (w.values[f.id] ?? null) !== null));
  const ticks = niceTicks(Math.max(4, ...t.weeks.flatMap((w) => known.map((f) => w.values[f.id] ?? 0))), 4);
  const few = families.filter((f) => t.tooFew.includes(f.id));
  return (
    <Card>
      <CardHeader icon={Search} title="Are people searching for them?" line="Google searches in the United States, last 12 months" right={<Legend items={groupLegend(known)} />} />
      <Lines label="Google searches by family" days={t.weeks.map((w) => w.from)} height={230} min={0} max={ticks[ticks.length - 1]} ticks={ticks} format={(n) => String(Math.round(n))} growing={growing(day)} series={known.map((f) => ({ id: f.id, label: f.name, color: GROUP[f.group].color, dark: GROUP[f.group].dark, values: t.weeks.map((w) => w.values[f.id] ?? null), tip: (i) => ({ title: f.name, color: GROUP[f.group].dark, store: 'Google searches', value: `${Math.round(t.weeks[i].values[f.id] ?? 0)} on Google's scale`, date: `Week from ${longDate(t.weeks[i].from)}`, meaning: 'The scale is relative. It is not a number of searches, and not sales.' }) }))} />
      <p className="mt-auto pt-3 text-label text-grey">{few.length ? `Too few searches to show: ${few.map((f) => f.name).join(', ')}. ` : ''}A relative scale, not a number of people. It does not prove sales.</p>
    </Card>
  );
}
