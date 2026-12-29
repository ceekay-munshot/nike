import { useMemo } from 'react';
import { LineChart, Palette, Sparkles, Trophy } from 'lucide-react';
import { familyRows, newColours } from '@shared/measure.mjs';
import type { Family, Place } from '../types';
import { useFiles } from '../lib/data';
import { GROUP, STORE } from '../lib/brand';
import { familyOf, familyPhoto, growing, shoeOf, useApp } from '../lib/app';
import { isWomens, longDate, plural, shortDate } from '../lib/format';
import { niceTicks } from '../lib/chartMath';
import { useChoice, useSub } from '../lib/state';
import { GroupFilter, groupLegend, inGroup, useGroup } from '../components/Filters';
import { FamilyLabel } from '../components/Shoe';
import { Legend } from '../components/charts/ChartBase';
import { Marks, useMark } from '../components/charts/Hover';
import { Lines } from '../components/charts/Lines';
import { Badge, Card, CardHeader, Empty, Loading } from '../components/ui/Card';
import { Dropdown, FilterRow, Segmented } from '../components/ui/Controls';
import { Photo, footLockerPhoto } from '../components/ui/Photo';
import { Table, type Column } from '../components/ui/Table';
import { SubTabs } from '../components/ui/Tabs';

const SUBS = ['best-seller-pages', 'new-arrivals'] as const;
export default function Popularity({ route }: { route: string[] }) {
  const { go } = useApp();
  const [sub, setSub] = useSub('popularity', route, SUBS, go);
  return (
    <>
      <SubTabs active={sub} onChange={setSub} tabs={[{ key: 'best-seller-pages', label: 'Best-seller pages', icon: Trophy }, { key: 'new-arrivals', label: 'New arrivals', icon: Sparkles }]} />
      {sub === 'best-seller-pages' ? <BestSellers /> : <NewArrivals />}
    </>
  );
}

function BestSellers() {
  const { products, date, days, day, openFamily } = useApp();
  const { data, loading } = useFiles('rankings');
  const [store, setStore] = useChoice('rank-store', ['nike', 'footlocker'] as const);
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
    <>
      <FilterRow><Segmented label="Best-seller page of" value={store} onChange={setStore} options={[{ value: 'nike', label: 'Nike.com' }, { value: 'footlocker', label: 'Foot Locker' }]} /><GroupFilter /></FilterRow>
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
    </>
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
