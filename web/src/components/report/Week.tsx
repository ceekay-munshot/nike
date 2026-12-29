import { useMemo, type ReactNode } from 'react';
import { CalendarCheck, Check, LayoutList, MessageSquareText, Percent, RotateCcw, Ruler, Swords, Trophy, X, Tag } from 'lucide-react';
import { LEAST_GOOD_DAYS, WEEKLY_ARROW_DAY, bandOf, dateOfDay, goodDays, weekRow, type Block, type Change, type WeekRow } from '@shared/measure.mjs';
import { oneDecimal, whenWords } from '@shared/report.mjs';
import type { Family } from '../../types';
import { BAND, GROUP } from '../../lib/brand';
import { familyPhoto, useApp } from '../../lib/app';
import { longDate, pct, plural, shortDate } from '../../lib/format';
import { blockName, span, useReportFiles, useWeekText } from '../../lib/report';
import { calcBack, calcPlace, calcPoints, calcWeek } from '../../lib/reportCalc';
import { usePhone } from '../../lib/state';
import { CalcButton } from '../CalcSheet';
import { FamilyRows } from '../FamilyRows';
import { groupLegend } from '../Filters';
import { FamilyLabel } from '../Shoe';
import { CellBar } from '../charts/Bars';
import { Legend } from '../charts/ChartBase';
import { Marks } from '../charts/Hover';
import { Badge, Card, CardHeader } from '../ui/Card';
import { Table, type Column } from '../ui/Table';
import { ARROWS, Mark, MiniArrow, TONES, WrittenBy } from './bits';

const KIND = { sale: Percent, page: Trophy, rivals: Swords, back: RotateCcw, sizes: Ruler, label: Tag };
const WHY = {
  sale: { good: 'Fewer colours on sale is good news.', bad: 'More colours on sale is not good news.', steady: 'Under 2 points we say steady.', none: 'A number without good or bad: there is no comparison yet, or it is about rivals.' },
  page: { good: 'Higher on the page is good news. It is a place, not a count of sales.', bad: 'Lower on the page is not good news. It is a place, not a count of sales.', steady: 'Under 2 places we say steady. It is a place, not a count of sales.', none: 'A place on a page, not a count of sales.' },
  rivals: { good: 'The change in colours on sale is better than at the rivals.', bad: 'The change in colours on sale is worse than at the rivals.', steady: 'Nike and the rivals moved about the same.', none: '' },
  back: { good: '', bad: '', steady: '', none: 'Sizes that were sold out and can be bought again.' },
  sizes: { good: '', bad: '', steady: '', none: 'Shown, not good or bad: fewer sizes can mean buying or less supply.' },
  label: { good: '', bad: '', steady: '', none: "Foot Locker's own label on the shoe's page. It is not a sales number, and we cannot check it." },
};

export function WeekView({ week, print = false }: { week: Block; print?: boolean }) {
  const { files, products, start, day } = useReportFiles();
  const { openCalc } = useApp();
  const { points, facts, by, at } = useWeekText(week);
  const days = useMemo(() => goodDays(files.families, week), [files.families, week]);
  const good = days.filter((d) => d.state === 'good').length;
  const compared = facts.map((f) => f.words.when).find(Boolean);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader icon={MessageSquareText} title={<span className="inline-flex items-center gap-2">What changed?<CalcButton what="What changed?" onClick={() => openCalc(calcPoints(facts, week, points.map((p) => p.fact), facts))} /></span>} line={`${blockName(week)}${week.finished ? `, ${span(week.from, week.to)}` : `: day ${week.day} of 7`}${compared ? `. Changes: ${compared}` : ''}`} />
        <Marks label="What changed?" className={`grid gap-3 ${print ? 'grid-cols-4' : 'sm:grid-cols-2 xl:grid-cols-4'}`}>
          {points.map((p) => {
            const f = facts.find((x) => x.id === p.fact); if (!f) return null;
            const t = TONES[f.tone]; const Icon = KIND[f.kind]; const Arrow = f.direction ? ARROWS[f.direction] : null;
            const color = f.group ? GROUP[f.group].dark : GROUP[products.families.find((x) => x.id === f.family)?.group ?? 'Established'].dark;
            return (
              <Mark key={p.fact} className="flex items-start gap-3 !rounded-xl p-3" tip={{ title: f.words.name, color, photo: f.family ? familyPhoto(products, f.family) : undefined, value: f.words.value ?? '', date: f.weekly ? `Average of ${blockName(week).toLowerCase()}` : longDate(at.date), rows: f.words.move ? [{ label: 'Change', value: f.words.move }] : undefined, meaning: WHY[f.kind][f.tone] || undefined }}>
                <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: t.bg }}><Icon size={20} strokeWidth={2.3} />{Arrow && <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full border-2 border-white" style={{ background: t.soft, color: t.ink }}><Arrow size={12} strokeWidth={3} /></span>}</span>
                <p className="min-w-0 text-text font-medium text-ink">{p.text}</p>
              </Mark>
            );
          })}
        </Marks>
        <WrittenBy by={by} />
      </Card>
      {good >= LEAST_GOOD_DAYS ? <FamilyTable week={week} print={print} /> : (
        <Card>
          <CardHeader icon={CalendarCheck} title="How did each family do?" line={`The weekly numbers need ${LEAST_GOOD_DAYS} good days`} right={<Badge tone="blue">{plural(good, 'good day')} so far</Badge>} />
          <WeekDays days={days} />
          <p className="mt-3 text-text text-slate">{week.finished ? 'This week had too few good days, so it has no weekly numbers.' : `The table opens on ${shortDate(dateOfDay(start, day + LEAST_GOOD_DAYS - good))}, if every day is read well.`}</p>
        </Card>
      )}
    </div>
  );
}

type TableRow = { f: Family; r: WeekRow };
/** The five weekly numbers of every family, with an arrow against the week before from day 14. */
function FamilyTable({ week: w, print }: { week: Block; print: boolean }) {
  const { files, products, start, day, latest } = useReportFiles();
  const { openCalc } = useApp();
  const phone = usePhone() && !print;
  const rows = useMemo(() => products.families.map((f) => ({ f, r: weekRow(files, f.id, w) })), [products, files, w]);
  const arrows = w.number > 1 && (w.number - 1) * 7 + w.day >= WEEKLY_ARROW_DAY;
  const base = (f: Family) => ({ title: f.name, color: GROUP[f.group].dark, photo: familyPhoto(products, f.id), store: 'Average of our main stores', date: `${blockName(w)}, ${span(w.from, w.last)}` });
  const few = <span className="text-label text-grey">Not enough days</span>;
  const beside = (node: ReactNode) => (arrows ? <span className="flex w-[46px] shrink-0 justify-end">{node ?? <span className="text-label text-grey">–</span>}</span> : null);
  const change = (c: Change | null, good?: 'up' | 'down') => beside(c && <MiniArrow direction={c.direction} text={String(Math.abs(Math.round(c.points)))} good={good} />);
  const was = (c: Change | null) => (c ? [{ label: 'The week before, same stores', value: pct(c.before) }, { label: 'This week, same stores', value: pct(c.after) }] : undefined);
  const scope = (f: Family) => ({ family: f.id });
  const columns: Column<TableRow>[] = [
    { key: 'f', header: 'Shoe family', sort: (x) => x.f.name, render: (x) => <span className="flex items-center gap-3"><span className="h-9 w-1 shrink-0 rounded-full" style={{ background: GROUP[x.f.group].color }} /><FamilyLabel id={x.f.id} compact line={x.f.familyLevelOnly ? 'Not in the group' : undefined} size={36} /></span> },
    { key: 'sale', header: 'On sale', width: '19%', sort: (x) => x.r.sale.value, render: ({ f, r }) => (r.sale.value === null ? few : <div className="flex items-center gap-1.5"><div className="min-w-0 flex-1"><CellBar value={r.sale.value} color={GROUP[f.group].color} text={pct(r.sale.value)} open={() => openCalc(calcWeek('sale', scope(f), files, w, latest))} tip={{ ...base(f), value: `${pct(r.sale.value)} on sale`, rows: was(r.sale.change), meaning: `${Math.round(r.sale.value * 100)} of every 100 colours were below the original price.` }} /></div>{change(r.sale.change, f.group === 'Rivals' ? undefined : 'down')}</div>) },
    { key: 'off', header: 'Average discount', width: '15%', align: 'center', sort: (x) => x.r.discount.value, render: ({ f, r }) => { const v = r.discount.value; if (v === null) return few; const band = bandOf(v)!; return <div className="flex items-center justify-center gap-1.5"><Mark open={() => openCalc(calcWeek('discount', scope(f), files, w, latest))} tip={{ ...base(f), value: Math.round(v * 100) < 1 ? 'Full price' : `${pct(v)} off on average`, rows: was(r.discount.change), meaning: 'Average over all colours. A colour at full price counts as 0.' }}><span className="tnum inline-block min-w-[76px] rounded-lg px-2 py-1 text-text font-semibold" style={{ background: BAND[band.id].bg, color: BAND[band.id].ink }}>{Math.round(v * 100) < 1 ? 'Full price' : `${pct(v)} off`}</span></Mark>{change(r.discount.change, f.group === 'Rivals' ? undefined : 'down')}</div>; } },
    { key: 'sizes', header: 'Sizes in stock', width: '19%', sort: (x) => x.r.sizes?.value ?? null, render: ({ f, r }) => (!r.sizes ? <span className="text-label text-grey">Sizes not followed</span> : r.sizes.value === null ? few : <div className="flex items-center gap-1.5"><div className="min-w-0 flex-1"><CellBar value={r.sizes.value} color={GROUP[f.group].color} text={pct(r.sizes.value)} open={() => openCalc(calcWeek('sizes', scope(f), files, w, latest))} tip={{ ...base(f), value: `${pct(r.sizes.value)} of sizes in stock`, rows: was(r.sizes.change), meaning: 'Not good or bad by itself: fewer sizes can mean buying or less supply.' }} /></div>{change(r.sizes.change)}</div>) },
    { key: 'back', header: 'Sizes that came back', width: '13%', align: 'center', sort: (x) => x.r.back?.value ?? null, render: ({ f, r }) => (!r.back ? <span className="text-label text-grey">Not followed</span> : r.back.value === null ? few : <div className="flex items-center justify-center gap-1.5"><Mark className="px-3 py-1" open={() => openCalc(calcBack(f.id, files, w))} tip={{ ...base(f), store: 'All our main stores added up', value: `${plural(r.back.value, 'size')} came back`, rows: r.back.change ? [{ label: 'The week before, same stores', value: String(r.back.change.before) }, { label: 'This week, same stores', value: String(r.back.change.after) }] : undefined, meaning: 'Sold out before, in stock again. Not good or bad by itself.' }}><span className="tnum font-semibold">{r.back.value}</span></Mark>{beside(r.back.change && <MiniArrow direction={r.back.change.direction} text={String(Math.abs(r.back.change.sizes))} />)}</div>) },
    { key: 'place', header: 'Average place, Nike.com page', width: '15%', align: 'center', sort: (x) => x.r.place?.place ?? null, render: ({ f, r }) => { const q = r.place; if (!q) return <span className="text-label text-grey">Not at Nike</span>; if (q.onPage === null) return few; const c = q.change; return <div className="flex items-center justify-center gap-1.5"><Mark open={() => openCalc(calcPlace(f.id, files, w))} tip={{ ...base(f), store: 'Nike.com best-seller page', value: q.place === null ? 'Not on first page' : `Average place ${oneDecimal(q.place)}`, rows: c ? [{ label: 'The week before', value: c.before === null ? 'Not on page' : oneDecimal(c.before) }, { label: 'This week', value: c.after === null ? 'Not on page' : oneDecimal(c.after) }] : undefined, meaning: q.womens ? "The shoe shown there is a women's version, so it is not counted in the signs." : 'A place on a page, not a count of sales.' }}>{q.place === null ? <span className="block text-label text-grey">Not on first page</span> : <span className="inline-flex flex-col items-center"><span className="tnum rounded-lg bg-[#e9e4fb] px-2.5 py-0.5 text-text font-bold text-[#3c2299]">{oneDecimal(q.place)}</span>{q.womens && <span className="text-label text-grey">women's</span>}</span>}</Mark>{beside(c && !c.off && <MiniArrow direction={c.direction} text={c.entered ? 'new' : c.left ? 'left' : String(Math.abs(Math.round(c.places ?? 0)))} good="up" />)}</div>; } },
  ];
  const first = dateOfDay(start, WEEKLY_ARROW_DAY);
  const label = w.number === 1 && day >= WEEKLY_ARROW_DAY ? 'Our first week' : arrows ? null : `Arrows: from ${shortDate(first)}`;
  return (
    <Card>
      <CardHeader icon={LayoutList} title="How did each family do?" line={`${blockName(w)}, ${span(w.from, w.last)}${arrows ? `. Arrows: ${whenWords('against the week before')}, in points or places` : ''}`} right={<>{label && <Badge tone="blue">{label}</Badge>}<Legend items={groupLegend()} /></>} />
      {phone ? <FamilyRows label="Families this week" right="On sale" rows={rows.map((x) => ({ f: x.f, bar: x.r.sale.value, main: pct(x.r.sale.value), more: columns.slice(1).map((c) => ({ label: c.key === 'place' ? 'Average place' : String(c.header), value: c.render(x, 0) })) }))} />
        : <Marks label="Families this week"><Table label="Families this week" columns={columns} rows={rows} getKey={(x) => x.f.id} minWidth={print ? undefined : 930} /></Marks>}
      {arrows && <p className="mt-2 text-label text-grey">Green arrow: good for Nike. Red: bad. Grey: steady, a rival, or not good or bad by itself.</p>}
    </Card>
  );
}

/** Seven boxes: read, missed, still to come. */
export function WeekDays({ days }: { days: { date: string; state: 'good' | 'missed' | 'later' }[] }) {
  return (
    <Marks label="Days of this week" className="grid grid-cols-7 gap-1.5 sm:gap-2">
      {days.map((d) => (
        <Mark key={d.date} tip={{ title: longDate(d.date), color: '#1b5fb5', value: d.state === 'good' ? 'Read well' : d.state === 'missed' ? 'Not read' : 'Still to come' }}
          className={`flex min-h-[64px] flex-col items-center justify-center gap-1 !rounded-xl ${d.state === 'good' ? 'bg-[#dcf5e6] text-[#0b5a2a]' : d.state === 'missed' ? 'bg-[#fde3e3] text-[#97191a]' : 'border border-dashed border-faint text-grey'}`}>
          {d.state === 'good' ? <Check size={18} strokeWidth={2.6} /> : d.state === 'missed' ? <X size={18} strokeWidth={2.6} /> : <span className="h-[18px]" />}
          <span className="tnum text-center text-label font-medium">{shortDate(d.date)}</span>
        </Mark>
      ))}
    </Marks>
  );
}
