import { useMemo } from 'react';
import { Award, LineChart, Palette, ShoppingBag, Sparkles, Tag, Trophy } from 'lucide-react';
import { LABEL_KINDS, familyRows, labelOn, labelRows, newColours, type LabelKind } from '@shared/measure.mjs';
import type { Family, Place, Shoe } from '../types';
import { useFiles } from '../lib/data';
import { GROUP, STORE } from '../lib/brand';
import { allShoes, familyOf, familyPhoto, growing, shoeOf, useApp } from '../lib/app';
import { isWomens, longDate, plural, shortDate } from '../lib/format';
import { niceTicks } from '../lib/chartMath';
import { useChoice, useSub } from '../lib/state';
import { GroupFilter, groupLegend, inGroup, useGroup } from '../components/Filters';
import { ExtraTag, FamilyLabel } from '../components/Shoe';
import { CellBar } from '../components/charts/Bars';
import { Legend } from '../components/charts/ChartBase';
import { Marks, useMark } from '../components/charts/Hover';
import { Lines } from '../components/charts/Lines';
import { Badge, Card, CardHeader, Empty, Loading } from '../components/ui/Card';
import { Dropdown, FilterRow, Segmented } from '../components/ui/Controls';
import { Photo, footLockerPhoto } from '../components/ui/Photo';
import { ScrollBox } from '../components/ui/ScrollBox';
import { Table, type Column } from '../components/ui/Table';
import { SubTabs } from '../components/ui/Tabs';

const SUBS = ['best-seller-pages', 'what-shoppers-buy', 'new-arrivals'] as const;
export default function Popularity({ route }: { route: string[] }) {
  const { go } = useApp();
  const [sub, setSub] = useSub('popularity', route, SUBS, go);
  return (
    <>
      <SubTabs active={sub} onChange={setSub} tabs={[{ key: 'best-seller-pages', label: 'Best-seller pages', icon: Trophy }, { key: 'what-shoppers-buy', label: 'What shoppers buy', icon: ShoppingBag }, { key: 'new-arrivals', label: 'New arrivals', icon: Sparkles }]} />
      {sub === 'best-seller-pages' ? <BestSellers /> : sub === 'what-shoppers-buy' ? <ShopperLabels /> : <NewArrivals />}
    </>
  );
}

function BestSellers() {
  const [store, setStore] = useChoice('rank-store', ['nike', 'footlocker', 'dicks'] as const);
  return (
    <>
      <FilterRow><Segmented label="Best-seller page of" value={store} onChange={setStore} options={[{ value: 'nike', label: 'Nike.com' }, { value: 'footlocker', label: 'Foot Locker' }, { value: 'dicks', label: "Dick's" }]} /><GroupFilter /></FilterRow>
      {store === 'dicks' ? <DicksBadges /> : <Places store={store} />}
    </>
  );
}

/** Dick's shows no order we can use, only a "Top Seller" badge on some shoe pages. Shown apart, in no answer. */
function DicksBadges() {
  const { products, days, openFamily } = useApp();
  const { data, loading } = useFiles('dicks');
  const [group] = useGroup();
  const mark = useMark();
  if (loading) return <Loading />;
  const top = data.dicks?.topSellers;
  if (!top) return <Card><Empty icon={Award}>No badge reading from Dick's yet.</Empty></Card>;
  const read = top.status === 'ok';
  const list = products.families.filter((f) => !f.familyLevelOnly && inGroup(group, f.group)).sort((a, b) => Number(top.families.includes(b.id)) - Number(top.families.includes(a.id)));
  const at = (f: Family, d: string) => { const x = top.days.find((y) => y.date === d); return !x || x.status !== 'ok' ? null : x.families.includes(f.id); };
  const tip = (f: Family, has: boolean | null, when: string) => ({ title: f.name, color: GROUP[f.group].dark, photo: familyPhoto(products, f.id), store: "Dick's list page", value: has === null ? 'Not read' : has ? 'Has the Top Seller badge' : 'No badge', date: longDate(when), rows: has && when === top.date && top.shoes.length ? [{ label: 'Our shoes on that page', value: '' }, ...top.shoes.filter((c) => shoeOf(products, c)?.family === f.id).map((c) => ({ label: `${shoeOf(products, c)!.colour ?? c}`, value: '' }))] : undefined, meaning: has ? "The store's own badge, for the shoe page with all its colours. Not a count of sales." : has === false ? `Not among the first ${top.shown ?? ''} shoes with a badge. That says nothing bad about the shoe.` : undefined });
  const wide = 27; // two weeks fit beside the names
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Card>
        <CardHeader icon={Award} title="Who has the Top Seller badge?" line={read ? `First ${top.shown} shoes on Dick's page of casual shoes` : `Not read on ${shortDate(top.date)}`} />
        <Marks label="Top Seller badges at Dick's" className="space-y-1.5">
          {list.map((f) => { const has = at(f, top.date); return (
            <div key={f.id} {...mark(tip(f, has, top.date), () => openFamily(f.id))} className={`flex items-center gap-3 rounded-xl px-2.5 py-1.5 transition hover:brightness-95 ${has ? 'bg-rowA' : 'bg-rowB'}`}>
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${has ? 'text-white' : 'bg-white text-grey'}`} style={has ? { background: GROUP[f.group].dark } : undefined}>{has ? <Award size={18} /> : '–'}</span>
              <Photo src={familyPhoto(products, f.id)} name={f.name} size={40} />
              <span className="min-w-0 flex-1 font-semibold">{f.name}{!has && <span className="block text-label font-normal text-grey">{has === null ? 'Not read' : 'No badge'}</span>}</span>
              {has && <Badge tone="gold">Top Seller</Badge>}
            </div>
          ); })}
        </Marks>
      </Card>
      <Card>
        <CardHeader icon={LineChart} title="Does the badge stay?" line="One box per day" right={<Legend items={groupLegend(list)} />} />
        <ScrollBox newestFirst className="pb-1"><Marks label="Badge by day" className="w-max min-w-full">
          <table className="border-separate border-spacing-[3px]">
            <thead><tr><th className="sticky left-0 z-10 bg-white" />{days.map((d, i) => <th key={d} data-newest={i === days.length - 1 || undefined} className="h-6 p-0 text-left text-label font-medium text-grey" style={{ minWidth: wide }}>{i % Math.max(1, Math.ceil(days.length / 6)) === 0 ? <span className="block w-0 whitespace-nowrap">{shortDate(d)}</span> : null}</th>)}</tr></thead>
            <tbody>{list.map((f) => (
              <tr key={f.id}><th scope="row" className="sticky left-0 z-10 bg-white pr-2 text-left font-normal"><FamilyLabel id={f.id} size={36} compact /></th>
                {days.map((d) => { const has = at(f, d); return <td key={d} className="p-0"><div {...mark(tip(f, has, d), () => openFamily(f.id))} className={`grid h-9 place-items-center rounded-md ${has ? 'text-white' : has === null ? 'border border-dashed border-faint bg-white' : 'bg-[#e9edf4] text-grey'}`} style={has ? { background: GROUP[f.group].dark } : undefined}>{has ? <Award size={15} /> : has === false ? '–' : null}</div></td>; })}
                {Array.from({ length: Math.max(0, 14 - days.length) }, (_, i) => <td key={`next${i}`} aria-hidden className="p-0"><div className="h-9 rounded-md bg-soft" style={{ width: wide }} /></td>)}
              </tr>))}
            </tbody>
          </table>
        </Marks></ScrollBox>
        <p className="mt-auto pt-2 text-label text-grey">The store decides who gets the badge. The page is sorted by "{top.sortedBy ?? 'unknown'}", so we save no place. Dick's is in no answer.</p>
      </Card>
    </div>
  );
}

/** The store's own labels on our shoes' pages. Not sales, never added up, and no label is not zero. */
function ShopperLabels() {
  const { products, days, day, date, openShoe } = useApp();
  const { data, loading } = useFiles('labels');
  const [store, setStore] = useChoice('label-store', ['footlocker', 'champs'] as const);
  const [kind, setKind] = useChoice('label-kind', ['bought', 'cart'] as const);
  const [group] = useGroup();
  const mark = useMark();
  const rows = useMemo(() => new Map(labelRows(data.labels).map((r) => [`${r.date}|${r.code}|${r.store}`, r])), [data.labels]);
  if (loading) return <Loading />;
  const name = STORE[store].name;
  const filters = <FilterRow><Segmented label="Store" value={store} onChange={setStore} options={[{ value: 'footlocker', label: 'Foot Locker' }, { value: 'champs', label: 'Champs Sports' }]} /><Segmented label="Label" value={kind} onChange={setKind} options={(['bought', 'cart'] as LabelKind[]).map((k) => ({ value: k, label: LABEL_KINDS[k] }))} /><GroupFilter /></FilterRow>;
  if (!rows.size) return <>{filters}<Card><Empty icon={ShoppingBag}>We have not read these labels yet.</Empty></Card></>;
  const at = (s: Shoe, d: string) => labelOn(rows.get(`${d}|${s.code}|${store}`), kind);
  const shoes = allShoes(products).filter((s) => inGroup(group, s.group));
  const words = { shown: '', not_shown: 'Label not shown', not_listed: 'Not listed', not_read: 'Not read' };
  const tip = (s: Shoe, d: string) => { const x = at(s, d); const info = d === data.labels!.date ? data.labels!.latest[`${s.code}|${store}`]?.[kind] : undefined; return { title: s.name, color: GROUP[s.group].dark, photo: s.image, store: `${name}'s own label · ${s.colour || s.code}`, value: x.count === null ? words[x.state] : `${x.count.toLocaleString('en-US')} ${kind === 'bought' ? 'bought in 7 days' : 'added to cart in 24 hours'}`, date: longDate(d), rows: info ? [{ label: `"${info.words}"`, value: '' }] : undefined, meaning: x.doubtful ? `Doubtful: ${info?.why ?? 'the number and the words did not agree.'}` : x.state === 'not_shown' ? 'The store shows no such label for this shoe. That is not zero.' : x.state === 'shown' ? "The store's own label, not a sales number. We cannot check it." : undefined }; };
  const shown = shoes.filter((s) => at(s, date).count !== null).sort((a, b) => at(b, date).count! - at(a, date).count!);
  const none = shoes.filter((s) => at(s, date).count === null);
  const most = Math.max(1, ...shown.map((s) => at(s, date).count!));
  const lines = shoes.map((s) => ({ s, values: days.map((d) => at(s, d).count) })).filter((l) => l.values.some((v) => v !== null));
  const ticks = niceTicks(Math.max(4, ...lines.flatMap((l) => l.values.map((v) => v ?? 0))), 4).filter((t) => Number.isInteger(t));
  const legend = groupLegend(products.families.filter((f) => shoes.some((s) => s.family === f.id)));
  return (
    <>
      {filters}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)]">
        <Card>
          <CardHeader icon={Tag} title={`What does ${name}'s own label say?`} line={`${LABEL_KINDS[kind]}, as shown on the shoe's page`} right={<Legend items={legend} />} />
          {shown.length > 0 ? <Marks label={`${LABEL_KINDS[kind]} at ${name}`} className="space-y-1">
            {shown.map((s) => { const x = at(s, date); return (
              <div key={s.code} className="flex items-center gap-2.5 rounded-xl bg-rowB px-2 py-1">
                <button type="button" onClick={() => openShoe(s.code)} className="group flex w-[136px] shrink-0 items-center gap-2 text-left sm:w-[214px]"><Photo src={s.image} name={s.name} size={38} /><span className="min-w-0"><span className="block text-label font-semibold text-ink group-hover:text-brand group-hover:underline sm:text-text">{s.name}</span><span className="block truncate text-label text-grey">{s.colour || s.code}</span></span></button>
                <div className="min-w-0 flex-1"><CellBar value={x.count} max={most} color={GROUP[s.group].color} text={`${x.count!.toLocaleString('en-US')}${x.doubtful ? '?' : ''}`} textWidth={48} open={() => openShoe(s.code)} tip={tip(s, date)} /></div>
                {s.extra && <span className="hidden sm:inline-flex"><ExtraTag /></span>}
              </div>
            ); })}
          </Marks> : <Empty icon={Tag} className="!flex-none">{name} shows no such label on our shoes today. That is not zero.</Empty>}
          {none.length > 0 && <Marks label="Shoes without this label" className="mt-3 border-t border-line pt-3">
            <p className="mb-2 text-label text-grey">Label not shown, or not listed ({none.length})</p>
            <div className="flex flex-wrap gap-1.5">{none.map((s) => <div key={s.code} {...mark(tip(s, date), () => openShoe(s.code))} className="flex items-center gap-1.5 rounded-lg bg-[#e9edf4] py-1 pl-1 pr-2 text-label text-grey transition hover:brightness-95"><Photo src={s.image} name={s.name} size={28} className="opacity-60 grayscale" /><span className="max-w-[150px] truncate">{s.name}{at(s, date).state === 'not_shown' ? '' : `: ${words[at(s, date).state].toLowerCase()}`}</span></div>)}</div>
          </Marks>}
        </Card>
        <Card>
          <CardHeader icon={LineChart} title="Is the number going up?" line="One line per shoe, each day. Gap: label not shown" right={<Legend items={legend} />} />
          {lines.length ? <Lines label={`${LABEL_KINDS[kind]} over time`} days={days} height={420} min={0} max={ticks[ticks.length - 1]} ticks={ticks} format={(n) => Math.round(n).toLocaleString('en-US')} growing={growing(day)} series={lines.map(({ s, values }) => ({ id: s.code, label: s.name, color: GROUP[s.group].color, dark: GROUP[s.group].dark, values, open: () => openShoe(s.code), tip: (i) => tip(s, days[i]) }))} /> : <Empty icon={LineChart}>No label to draw yet with these choices.</Empty>}
          <p className="mt-auto pt-3 text-label text-grey">These are {name}'s own labels. They are not sales of Nike, we cannot check them, and we never add them up.{shown.some((s) => at(s, date).doubtful) ? ' "?" = doubtful: the number and the words did not agree.' : ''}</p>
        </Card>
      </div>
    </>
  );
}

function Places({ store }: { store: 'nike' | 'footlocker' }) {
  const { products, date, days, day, openFamily } = useApp();
  const { data, loading } = useFiles('rankings');
  const [group] = useGroup();
  const mark = useMark();
  if (loading) return <Loading />;
  const board = data.rankings?.stores[store];
  const today = board?.days.find((d) => d.date === date);
  const ok = today?.status === 'ok';
  const out = Math.max(24, ...(board?.days ?? []).map((d) => d.outOf ?? 0));
  const list = products.families.filter((f) => inGroup(group, f.group) && (store !== 'nike' || f.brand === 'Nike' || f.brand === 'Jordan'));
  const placeOf = (f: Family): Place | undefined => (ok ? today!.positions[f.id] : undefined);
  const ranked = [...list].sort((a, b) => (placeOf(a)?.position ?? 999) - (placeOf(b)?.position ?? 999));
  const name = `${STORE[store].name} best-seller page`;
  const tip = (f: Family, p: Place | undefined, when: string) => ({ title: f.name, color: GROUP[f.group].dark, photo: familyPhoto(products, f.id), store: name, value: p?.position ? `Place ${p.position}` : p ? 'Not on first page' : 'Not read', date: longDate(when), rows: p?.title ? [{ label: 'Shoe shown there', value: '' }, { label: p.title, value: '' }] : undefined, meaning: p?.position ? (isWomens(p.who) ? "The shoe shown there is a women's version." : 'A place on a page, not a count of sales.') : undefined });
  const ticks = out > 30 ? [1, 12, 24, 36, 48] : [1, 6, 12, 18, 24];
  return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card>
          <CardHeader icon={Trophy} title="Who is highest today?" line={ok ? `Place on the first page, out of ${today!.outOf}` : 'The page could not be read today'} />
          <Marks label={`Places on the ${name}`} className="space-y-1.5">
            {ranked.map((f) => {
              const p = placeOf(f); const at = p?.position;
              return (
                <div key={f.id} {...mark(tip(f, p, date), () => openFamily(f.id))} className={`flex items-center gap-3 rounded-xl px-2.5 py-1.5 transition hover:brightness-95 ${at ? 'bg-rowA' : 'bg-rowB'}`}>
                  <span className={`tnum grid h-9 w-9 shrink-0 place-items-center rounded-lg text-title font-bold ${at ? 'text-white' : 'bg-white text-grey'}`} style={at ? { background: GROUP[f.group].dark } : undefined}>{at ?? '–'}</span>
                  <Photo src={familyPhoto(products, f.id)} name={f.name} size={40} />
                  <span className="min-w-0 flex-1 font-semibold">{f.name}{!at && <span className="block text-label font-normal text-grey">{p ? 'Not on first page' : 'Not read today'}</span>}</span>
                  <span className="flex shrink-0 flex-col items-end gap-0.5 xl:flex-row xl:gap-1">{at && isWomens(p!.who) && <Badge tone="pink">Women's version</Badge>}{at && p!.onDiscount && <Badge tone="gold">On sale</Badge>}</span>
                </div>
              );
            })}
          </Marks>
        </Card>
        <Card>
          <CardHeader icon={LineChart} title="Are they moving up?" line="Place each day, 1 is at the top. Gap: not on first page" right={<Legend items={groupLegend(list)} />} />
          <Lines label="Place over time" upsideDown names days={days} height={Math.max(300, list.length * 58 - 34)} min={1} max={out} ticks={ticks} format={(n) => String(Math.round(n))} growing={growing(day)} series={list.map((f) => ({ id: f.id, label: f.name, color: GROUP[f.group].color, dark: GROUP[f.group].dark, values: days.map((d) => { const x = board?.days.find((y) => y.date === d); return x?.status === 'ok' ? x.positions[f.id]?.position ?? null : null; }), tip: (i) => tip(f, board?.days.find((y) => y.date === days[i])?.positions[f.id], days[i]), open: () => openFamily(f.id) }))} />
          <p className="mt-auto pt-2 text-label text-grey">The store decides this order. It does not say how many pairs are sold.</p>
        </Card>
      </div>
  );
}

function NewArrivals() {
  const { products, days, day, openShoe, openFamily } = useApp();
  const { data, loading } = useFiles('styles', 'families');
  const [store, setStore] = useChoice('colour-store', ['nike', 'footlocker', 'champs', 'shoepalace', 'dtlr'] as const);
  const [group] = useGroup();
  const fresh = useMemo(() => newColours(data.styles).filter((s) => inGroup(group, familyOf(products, s.family)?.group ?? 'Established')), [data.styles, group, products]);
  if (loading) return <Loading />;
  type New = (typeof fresh)[number];
  const photo = (s: New) => shoeOf(products, s.code)?.image ?? (s.firstStore === 'footlocker' || s.firstStore === 'champs' ? footLockerPhoto(s.code) : familyPhoto(products, s.family));
  const columns: Column<New>[] = [
    { key: 'date', header: 'First seen', width: 124, sort: (s) => s.firstSeen, render: (s) => <span className="tnum whitespace-nowrap font-medium">{shortDate(s.firstSeen)}</span> },
    { key: 'shoe', header: 'Shoe', sort: (s) => s.title, render: (s) => <button type="button" onClick={() => (shoeOf(products, s.code) ? openShoe(s.code) : openFamily(s.family))} className="group flex items-center gap-3 text-left"><Photo src={photo(s)} name={s.title} size={40} /><span><span className="block font-semibold group-hover:text-brand group-hover:underline">{s.title}</span><span className="block text-label text-grey">{s.code}</span></span></button> },
    { key: 'family', header: 'Family', sort: (s) => familyOf(products, s.family)?.name ?? '', render: (s) => <span className="flex items-center gap-1.5 whitespace-nowrap"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: GROUP[familyOf(products, s.family)!.group].color }} />{familyOf(products, s.family)!.name}</span> },
    { key: 'store', header: 'First store', sort: (s) => STORE[s.firstStore].name, render: (s) => STORE[s.firstStore].name },
    { key: 'tag', header: 'Store says', render: (s) => (s.justIn ? <Badge tone="blue"><Sparkles size={13} />Just in</Badge> : <span className="text-label text-grey">No "new" label</span>) },
  ];
  const rows = familyRows(data.families).filter((r) => r.store === store);
  const list = products.families.filter((f) => inGroup(group, f.group) && rows.some((r) => r.family === f.id && r.listed !== null));
  const partial = Object.keys(data.families?.partialNotes ?? {}).some((k) => k.endsWith(`|${store}`));
  return (
    <>
      <FilterRow><GroupFilter /><Dropdown label="Store in the colour chart" value={store} onChange={setStore} options={products.stores.map((s) => ({ value: s.id as typeof store, label: STORE[s.id].name, color: STORE[s.id].color }))} /></FilterRow>
      <div className="space-y-4">
        <Card>
          <CardHeader icon={Sparkles} title="Which new colours arrived?" line={fresh.length ? `${plural(fresh.length, 'colour')} first seen after day 1, newest first` : 'Colours first seen after day 1'} />
          {fresh.length ? <Table label="New colours" columns={columns} rows={fresh} getKey={(s) => s.code} maxHeight={380} minWidth={720} /> : <Empty icon={Sparkles}>{day === 1 ? `Today is day 1. We wrote down ${(data.styles?.rows.length ?? 0).toLocaleString('en-US')} colours. New ones will show here from tomorrow.` : 'No new colours yet with these choices.'}</Empty>}
        </Card>
        <Card>
          <CardHeader icon={Palette} title={`How many colours does ${STORE[store].name} list?`} line={partial ? 'Some of these pages show only part of the range' : 'Number of colours per family, each day'} right={<Legend items={groupLegend(list)} />} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {list.map((f) => {
              const mine = new Map(rows.filter((r) => r.family === f.id && r.status === 'ok').map((r) => [r.date, r]));
              const values = days.map((d) => mine.get(d)?.listed ?? null); const now = [...values].reverse().find((v) => v !== null) ?? null;
              const ticks = niceTicks(Math.max(4, ...values.map((v) => v ?? 0)), 2).filter((t) => Number.isInteger(t));
              const part = !!data.families?.partialNotes[`${f.id}|${store}`];
              return (
                <div key={f.id} className="min-w-0 rounded-xl border border-line bg-rowB p-3">
                  <div className="mb-1 flex items-center justify-between gap-2"><FamilyLabel id={f.id} size={36} line={part ? 'Partial count' : undefined} /><span className="tnum text-title font-bold">{now ?? '–'}</span></div>
                  <Lines label={`${f.name}: colours listed`} days={days} height={120} min={0} max={ticks[ticks.length - 1]} ticks={ticks} format={(n) => String(Math.round(n))} growing={growing(day)} series={[{ id: f.id, label: f.name, color: GROUP[f.group].color, dark: GROUP[f.group].dark, values, open: () => openFamily(f.id), tip: (i) => ({ title: f.name, color: GROUP[f.group].dark, photo: familyPhoto(products, f.id), store: STORE[store].name, value: values[i] === null ? 'Not read' : plural(values[i]!, 'colour'), date: longDate(days[i]), rows: values[i] === null ? undefined : [{ label: 'Of these, can be bought', value: String(mine.get(days[i])?.available ?? '–') }], meaning: part ? 'The page shows only part of the range. Do not compare the number with other stores.' : 'Colours listed on the store pages, sold-out ones too.' }) }]} />
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </>
  );
}
