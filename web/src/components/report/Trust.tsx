import { useMemo, type ReactNode } from 'react';
import { CalendarCheck, Check, Clock, HelpCircle, Info, Scale, Shuffle } from 'lucide-react';
import { FIRST_ARROW_DAY, WEEKLY_ARROW_DAY, allDays, dateOfDay, familySigns, numberFor, readingShares, shareTone, type Block, type Change, type FamilySigns, type PlaceChange } from '@shared/measure.mjs';
import { whenWords } from '@shared/report.mjs';
import type { Family } from '../../types';
import { GROUP, STORE } from '../../lib/brand';
import { familyPhoto, useApp } from '../../lib/app';
import { calcFor } from '../../lib/calc';
import { isWomens, longDate, pct, plural, shortDate } from '../../lib/format';
import { span, useReportFiles } from '../../lib/report';
import { placeNote } from '../../lib/reportCalc';
import { usePhone } from '../../lib/state';
import { FamilyRows } from '../FamilyRows';
import { groupLegend } from '../Filters';
import { FamilyLabel } from '../Shoe';
import { CellBar } from '../charts/Bars';
import { Legend } from '../charts/ChartBase';
import { Marks, useMark } from '../charts/Hover';
import { Badge, Card, CardHeader } from '../ui/Card';
import { ScrollBox } from '../ui/ScrollBox';
import { Table, type Column } from '../ui/Table';
import { Mark, MiniArrow } from './bits';
import { OutsideChecks } from './Checks';

const LIGHT = { good: { bg: '#bdeccd', ink: '#0b4a22', word: 'read well' }, part: { bg: '#ffe08a', ink: '#5a3d00', word: 'partly read' }, bad: { bg: '#c9302c', ink: '#ffffff', word: 'under 80%' } };
const LEVELS = [{ label: '95% or more', color: LIGHT.good.bg }, { label: '80 to 94%', color: LIGHT.part.bg }, { label: 'Under 80%', color: LIGHT.bad.bg }];

export function TrustView({ month, print = false, filter }: { month: Block; print?: boolean; filter?: ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">{filter}<p className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#dfeafb] px-4 py-1.5 text-center text-text font-semibold text-[#134a90]"><Info size={16} className="shrink-0" />We track prices and sizes, not sales.</p></div>
      <ReadGrid month={month} print={print} />
      <AgreeTable print={print} />
      {!print && <OutsideChecks />}
    </div>
  );
}

function ReadGrid({ month, print }: { month: Block; print: boolean }) {
  const { files, products, date } = useReportFiles();
  const { health } = useApp();
  const mark = useMark(); const phone = usePhone() && !print;
  // The whole month on a wide screen, so the grid fills up day by day. On a phone only the days so far.
  const days = useMemo(() => allDays(month.from, phone ? month.last : month.to), [month, phone]);
  const shares = useMemo(() => readingShares({ products, history: files.history, days: days.filter((d) => d <= date) }), [products, files, days, date]);
  return (
    <Card>
      <CardHeader icon={CalendarCheck} title="Did we read every store?" line={`Percent of our readings that worked, ${span(month.from, month.last)}${health?.dicks ? ". Dick's is a separate extra" : ''}`} right={<Legend items={LEVELS} />} />
      <Marks label="Readings per store and day">
        <ScrollBox newestFirst={phone} className="pb-1">
          <table className="border-separate border-spacing-[3px] text-label" style={{ width: phone ? undefined : '100%', tableLayout: phone ? undefined : 'fixed', minWidth: phone ? undefined : 920 }} aria-label="Readings per store and day">
            <thead><tr><th className="sticky left-0 z-10 w-[128px] bg-white" />{days.map((d, i) => { const first = i === 0 || d.endsWith('-01'); return <th key={d} scope="col" className={`tnum h-8 whitespace-nowrap p-0 align-bottom font-medium ${d > date ? 'text-[#8b97ab]' : 'text-slate'}`}><span className="block leading-4 text-grey">{first ? shortDate(d).split(' ')[1] : ''}</span>{Number(d.slice(8))}</th>; })}</tr></thead>
            <tbody>
              {shares.map((s) => (
                <tr key={s.store}>
                  <th scope="row" className="sticky left-0 z-10 w-[128px] bg-white pr-2 text-left font-medium text-ink"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: STORE[s.store].color }} />{STORE[s.store].name}</span></th>
                  {days.map((d) => {
                    const x = s.days.find((y) => y.date === d);
                    if (!x) return <td key={d} className="p-0"><span className="block h-7 rounded-md border border-dashed border-faint" /></td>;
                    const l = LIGHT[shareTone(x.share)]; const n = Math.round(x.share * 100);
                    return <td key={d} className="p-0"><span {...mark({ title: `${STORE[s.store].name}: ${l.word}`, color: STORE[s.store].dark, value: `${n}% of readings worked`, date: longDate(d), rows: [{ label: 'Readings that worked', value: `${x.good} of ${s.expected}` }], meaning: x.good ? undefined : 'No good reading that day. We leave a gap, we never guess.' })} className="tnum grid h-7 min-w-[30px] place-items-center rounded-md font-semibold" style={{ background: l.bg, color: l.ink }}>{n}</span></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollBox>
      </Marks>
    </Card>
  );
}

const RESULT = { agree: { tone: 'green', word: 'Agree', icon: Check }, mixed: { tone: 'gold', word: 'Mixed', icon: Shuffle }, early: { tone: 'blue', word: 'Too early', icon: Clock }, missing: { tone: 'grey', word: 'Not enough data', icon: HelpCircle } } as const;
function AgreeTable({ print }: { print: boolean }) {
  const { files, products, start, date, day, latest } = useReportFiles();
  const { openCalc, openFamily } = useApp();
  const phone = usePhone() && !print;
  const families = products.families.filter((f) => f.group !== 'Rivals');
  type Row = { f: Family; s: FamilySigns; sale: number | null; sizes: number | null; place: { position: number | null; who?: string } | null };
  const today = files.rankings?.stores.nike?.days.find((d) => d.date === date && d.status === 'ok');
  const rows = useMemo<Row[]>(() => families.map((f) => {
    const now = (measure: 'sale' | 'sizes') => numberFor({ ...files, date, measure, scope: { family: f.id } }).value;
    return { f, s: familySigns({ ...files, family: f.id, date }), sale: now('sale'), sizes: f.familyLevelOnly ? null : now('sizes'), place: today?.positions[f.id] ?? null };
  }), [files, date]); // eslint-disable-line react-hooks/exhaustive-deps
  const arrows = day >= FIRST_ARROW_DAY;
  const label = rows.map((r) => r.s.sale?.label).find(Boolean);
  const base = (f: Family) => ({ title: f.name, color: GROUP[f.group].dark, photo: familyPhoto(products, f.id), date: `Read on ${longDate(date)}` });
  const pair = (c: Change | null) => (c ? [{ label: span(...c.earlier), value: pct(c.before) }, { label: span(...c.later), value: pct(c.after) }] : undefined);
  const beside = (node: ReactNode) => (arrows ? <span className="flex w-[52px] shrink-0 justify-end">{node ?? <span className="text-label text-grey">–</span>}</span> : null);
  const moved = (c: PlaceChange | null) => c && !c.off && <MiniArrow direction={c.direction} good="up" text={c.entered ? 'new' : c.left ? 'left' : String(Math.abs(Math.round(c.places ?? 0)))} />;
  // Air Jordan 1 Mid and High have no shoe among our 20. Where an extra shoe is followed, the table says so.
  const extraOnly = (f: Family) => {
    const extra = (products.extra ?? []).filter((s) => s.family === f.id); const text = plural(extra.length, 'extra shoe');
    return extra.length ? <Mark className="inline-block" tip={{ ...base(f), value: `${text} only`, rows: extra.map((s) => ({ label: s.name, value: s.code })), meaning: 'We follow the sizes of these extra shoes every day. They are not in the averages, so there is no percent here. See them in Sizes & Stock.' }}><span className="text-label text-grey">{text} only</span></Mark> : <span className="text-label text-grey">Sizes not followed</span>;
  };
  const columns: Column<Row>[] = [
    { key: 'f', header: 'Shoe family', sort: (x) => x.f.name, render: (x) => <span className="flex items-center gap-3"><span className="h-9 w-1 shrink-0 rounded-full" style={{ background: GROUP[x.f.group].color }} /><FamilyLabel id={x.f.id} compact line={x.f.familyLevelOnly ? 'Not in the group' : undefined} size={32} /></span> },
    { key: 'sale', header: 'On sale', width: '22%', sort: (x) => x.sale, render: ({ f, s, sale }) => <div className="flex items-center gap-1.5"><div className="min-w-0 flex-1"><CellBar value={sale} color={GROUP[f.group].color} text={pct(sale)} open={() => openCalc(calcFor({ measure: 'sale', scope: { family: f.id }, products, families: files.families, latest, date, start }))} tip={{ ...base(f), value: `${pct(sale)} on sale`, rows: pair(s.sale), meaning: 'Fewer colours on sale is a good sign.' }} /></div>{beside(s.sale && <MiniArrow direction={s.sale.direction} good="down" text={String(Math.abs(Math.round(s.sale.points)))} />)}</div> },
    { key: 'page', header: 'Place on best-seller page', width: '20%', align: 'center', sort: (x) => x.place?.position ?? null, render: ({ f, s, place }) => <div className="flex items-center justify-center gap-1.5"><Mark open={() => openFamily(f.id)} tip={{ ...base(f), store: 'Nike.com best-seller page', value: !place ? 'Not read today' : place.position === null ? 'Not on first page' : `Place ${place.position}`, meaning: s.womens || isWomens(place?.who) ? "The shoe shown there is a women's version. It is shown, but not counted." : s.page ? placeNote(s.page) : 'A place on a page, not a count of sales.' }}>{!place ? <span className="text-label text-grey">Not read today</span> : place.position === null ? <span className="text-label text-grey">Not on first page</span> : <span className="inline-flex flex-col items-center"><span className="tnum rounded-lg bg-[#e9e4fb] px-2.5 py-0.5 text-text font-bold text-[#3c2299]">{place.position}</span>{isWomens(place.who) && <span className="text-label text-grey">women's</span>}</span>}</Mark>{beside(moved(s.page))}</div> },
    { key: 'sizes', header: 'Sizes in stock', width: '22%', sort: (x) => x.sizes, render: ({ f, s, sizes }) => (f.familyLevelOnly ? extraOnly(f) : <div className="flex items-center gap-1.5"><div className="min-w-0 flex-1"><CellBar value={sizes} color={GROUP[f.group].color} text={pct(sizes)} open={() => openCalc(calcFor({ measure: 'sizes', scope: { family: f.id }, products, history: files.history, latest, date, start }))} tip={{ ...base(f), value: `${pct(sizes)} of sizes in stock`, rows: pair(s.sizes), meaning: 'Shown, not counted: fewer sizes can mean buying or less supply.' }} /></div>{beside(s.sizes && <MiniArrow direction={s.sizes.direction} text={String(Math.abs(Math.round(s.sizes.points)))} />)}</div>) },
    { key: 'r', header: 'Do they agree?', width: '14%', align: 'center', sort: (x) => ['agree', 'mixed', 'missing', 'early'].indexOf(x.s.result), render: ({ f, s }) => { const r = RESULT[s.result]; const I = r.icon; return <Mark className="inline-block" tip={{ ...base(f), value: r.word, meaning: { agree: '"On sale" and the best-seller page say the same: both good, both bad or both steady.', mixed: '"On sale" and the best-seller page do not say the same.', early: `The first answer comes on ${shortDate(dateOfDay(start, WEEKLY_ARROW_DAY))}.`, missing: 'One of the two cannot be read yet.' }[s.result] }}><Badge tone={r.tone}><I size={13} strokeWidth={2.6} />{r.word}</Badge></Mark>; } },
  ];
  return (
    <Card>
      <CardHeader icon={Scale} title="Do the signs agree?" line={arrows ? `Today, and the change ${whenWords(label ?? '') ?? 'since we started'}` : 'Today'} right={<>{day < WEEKLY_ARROW_DAY && <Badge tone="blue">Answer from {shortDate(dateOfDay(start, WEEKLY_ARROW_DAY))}</Badge>}<Legend items={groupLegend(families)} /></>} />
      {phone ? <FamilyRows label="Signs per family" right="Do they agree?" rows={rows.map((x) => ({ f: x.f, main: columns[4].render(x, 0), more: columns.slice(1, 4).map((c) => ({ label: c.key === 'page' ? 'Best-seller page' : String(c.header), value: c.render(x, 0) })) }))} />
        : <Marks label="Signs per family"><Table label="Signs per family" columns={columns} rows={rows} getKey={(x) => x.f.id} minWidth={print ? undefined : 910} /></Marks>}
    </Card>
  );
}
