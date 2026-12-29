import { useMemo } from 'react';
import { ArchiveRestore, ArrowDownRight, ArrowUpRight, Building2, EyeOff, Ruler, Sparkles, Store, XCircle } from 'lucide-react';
import { priceAt, shelfWords, shopsPerSize, sizeEventsPerDay } from '@shared/measure.mjs';
import type { Shoe, ShelfEvent } from '../types';
import { useFiles } from '../lib/data';
import { SIZE_IN, SIZE_OUT, STORE } from '../lib/brand';
import { STATUS, allShoes, familyOf, familyPhoto, shoeOf, useApp } from '../lib/app';
import { longDate, money, offText, plural, shortDate } from '../lib/format';
import { useChoice, useSub } from '../lib/state';
import { GroupFilter, inGroup, useGroup } from '../components/Filters';
import { SIZE_WORD, ShoeLabel, SizeCell, sizeWords } from '../components/Shoe';
import { CellBar } from '../components/charts/Bars';
import { Legend } from '../components/charts/ChartBase';
import { Columns } from '../components/charts/Columns';
import { Marks } from '../components/charts/Hover';
import { Badge, Card, CardHeader, Empty, Loading } from '../components/ui/Card';
import { Dropdown, FilterRow } from '../components/ui/Controls';
import { Photo } from '../components/ui/Photo';
import { Table, type Column } from '../components/ui/Table';
import { SubTabs } from '../components/ui/Tabs';

const SUBS = ['size-grid', 'shops-holding', 'sold-out-and-back'] as const;
export default function Sizes({ route }: { route: string[] }) {
  const { go } = useApp();
  const [sub, setSub] = useSub('sizes', route, SUBS, go);
  return (
    <>
      <SubTabs active={sub} onChange={setSub} tabs={[{ key: 'size-grid', label: 'Size grid', icon: Ruler }, { key: 'shops-holding', label: 'Shops holding', icon: Building2 }, { key: 'sold-out-and-back', label: 'Sold out & back', icon: ArchiveRestore }]} />
      {sub === 'size-grid' ? <SizeGrid /> : sub === 'shops-holding' ? <Shops /> : <SoldOut />}
    </>
  );
}

function SizeGrid() {
  const { products, latest, date, openShoe } = useApp();
  const [store, setStore] = useChoice('size-store', ['nike', 'footlocker', 'champs', 'shoepalace', 'dtlr', 'dicks'] as const);
  const [group] = useGroup();
  const { data } = useFiles('dicks');
  const dicks = store === 'dicks' ? data.dicks : null;
  const read = (s: Shoe) => {
    if (store !== 'dicks') { const r = latest?.readings[`${s.code}|${store}`]; return { r, status: r?.status ?? 'error', sizes: r?.sizes, price: r?.price, discount: r?.discount, when: date }; }
    const d = dicks?.readings[s.code];
    return { r: undefined, status: d?.confirmed ? d.status : 'not_listed', sizes: d?.confirmed ? d.sizes : undefined, price: d?.price, discount: d?.discount, when: dicks?.date ?? date };
  };
  const wanted = (store === 'dicks' ? products.shoes : allShoes(products)).filter((s) => inGroup(group, s.group));
  const shown = wanted.filter((s) => read(s).status !== 'not_listed');
  const hidden = wanted.length - shown.length;
  const st = STORE[store];
  const count = (p?: string) => (p ? [...p].filter((c) => c === '1').length : 0);
  const columns: Column<Shoe>[] = [
    { key: 'shoe', header: 'Shoe', sort: (s) => `${s.name} ${s.code}`, render: (s) => <ShoeLabel shoe={s} compact note={dicks?.readings[s.code]?.matchedBy === 'style number' ? 'Matched by style number' : undefined} /> },
    ...products.sizes.map((size, i): Column<Shoe> => ({ key: size, header: size, align: 'center', plain: true, width: 68, render: (s) => { const x = read(s); const v = x.sizes?.[i]; return <div className="px-[2px] py-1">{v ? <SizeCell state={v} open={() => openShoe(s.code)} tip={{ title: `${s.name}, size ${size}`, color: st.dark, photo: s.image, store: `${st.name} · ${s.colour || s.code}`, value: SIZE_WORD[v] ?? 'Unknown', date: longDate(x.when), meaning: sizeWords(x.r, store, size) ?? (v === '-' ? 'The store does not offer this size.' : v === '?' ? "The page did not show the stock of this size." : v === '1' ? 'This size can be bought online.' : 'This size cannot be bought online.') }} /> : null}</div>; } })),
    { key: 'n', header: 'In stock', align: 'right', width: 104, sort: (s) => { const x = read(s); return x.sizes && !(x.sizes.includes('?') && !count(x.sizes)) ? count(x.sizes) : null; }, render: (s) => { const x = read(s); const unknown = x.sizes?.includes('?'); return x.sizes && !(unknown && !count(x.sizes)) ? <span className="tnum whitespace-nowrap font-semibold">{unknown ? 'At least ' : ''}{count(x.sizes)}{unknown ? '' : ' of 9'}</span> : <span className="text-label text-grey">{STATUS[x.status] ?? 'Not shown'}</span>; } },
    { key: 'p', header: 'Price', align: 'right', width: 116, sort: (s) => read(s).price ?? null, render: (s) => { const x = read(s); const words = shelfWords({ status: x.status, sizes: x.sizes, discount: x.discount }).split(': ')[1]; return x.price != null ? <span className="block"><span className="tnum block font-semibold">{money(x.price)}</span><span className="block text-label text-grey">{words && count(x.sizes) <= 4 ? words.replace('.', '') : offText(x.discount)}</span></span> : <span className="text-label text-grey">No price</span>; } },
  ];
  return (
    <>
      <FilterRow><Dropdown label="Store" value={store} onChange={setStore} options={products.stores.map((s) => ({ value: s.id as typeof store, label: STORE[s.id].name, color: STORE[s.id].color })).concat([{ value: 'dicks', label: "Dick's (shown apart)", color: STORE.dicks.color }])} /><GroupFilter /></FilterRow>
      <Card>
        <CardHeader icon={Ruler} title={`Which sizes can you buy at ${st.name}?`} line="Men's US sizes, today" right={<Legend items={[{ label: '✓ In stock', color: SIZE_IN }, { label: '✕ Sold out', color: SIZE_OUT }, { label: '– Not offered', color: '#e3e8f1' }]} />} />
        {shown.length ? <Marks label="Sizes by shoe" className="min-h-0"><Table label={`Sizes at ${st.name}`} columns={columns} rows={shown} getKey={(s) => s.code} maxHeight={690} minWidth={760} /></Marks> : <Empty icon={Store}>{store === 'dicks' ? "None of these shoes could be confirmed on Dick's pages." : `${st.name} does not sell these shoes.`}</Empty>}
        {hidden > 0 && shown.length > 0 && <p className="mt-2 text-label text-grey">{store === 'dicks' ? `${plural(hidden, 'shoe')} could not be confirmed on Dick's pages, so we leave ${hidden === 1 ? 'it' : 'them'} out.` : `${plural(hidden, 'shoe')} not listed at ${st.name}.`}</p>}
      </Card>
    </>
  );
}

function Shops() {
  const { products, latest, date, openShoe } = useApp();
  const [group] = useGroup();
  const list = allShoes(products).filter((s) => inGroup(group, s.group));
  const [picked, setPicked] = useChoice('shops-shoe', allShoes(products).map((s) => s.code), list[0].code);
  const shoe = shoeOf(products, list.some((s) => s.code === picked) ? picked : list[0].code)!;
  const at = (s: Shoe, store: string) => latest?.readings[`${s.code}|${store}`];
  const n = (s: Shoe, store: string) => shopsPerSize(at(s, store), products.sizes);
  const max = Math.max(1, ...allShoes(products).flatMap((s) => ['footlocker', 'champs'].map((st) => n(s, st) ?? 0)));
  const words = (v: number | null) => (v === null ? 'Not listed' : v === 0 ? 'No shops shown' : v < 1 ? 'Under 1' : Math.round(v).toLocaleString('en-US'));
  const bar = (s: Shoe, store: string) => { const v = n(s, store); return <CellBar value={v} max={max} color={STORE[store].color} text={v === null || v === 0 ? '–' : v < 1 ? '<1' : words(v)} open={() => openShoe(s.code)} tip={{ title: s.name, color: STORE[store].dark, photo: s.image, store: `${STORE[store].name} · ${s.colour || s.code}`, value: v ? `${words(v)} ${v < 1 ? 'shop' : 'shops'}` : words(v), date: longDate(date), meaning: v ? 'Average number of shops holding one of our 9 sizes.' : v === 0 ? 'No shops shown. That is not the same as sold out.' : 'The store does not list this shoe.' }} />; };
  const columns: Column<Shoe>[] = [
    { key: 'shoe', header: 'Shoe', sort: (s) => `${s.name} ${s.code}`, render: (s) => <ShoeLabel shoe={s} compact /> },
    { key: 'footlocker', header: 'Foot Locker', width: '34%', sort: (s) => n(s, 'footlocker'), render: (s) => bar(s, 'footlocker') },
    { key: 'champs', header: 'Champs Sports', width: '34%', sort: (s) => n(s, 'champs'), render: (s) => bar(s, 'champs') },
  ];
  return (
    <>
      <FilterRow><GroupFilter /><Dropdown label="Shoe in the size chart" width={300} searchable value={shoe.code} onChange={setPicked} options={list.map((s) => ({ value: s.code, label: s.name, hint: s.colour || s.code, photo: s.image, group: familyOf(products, s.family)?.name, find: s.code }))} /></FilterRow>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader icon={Building2} title="How many shops hold each shoe?" line="Average per size. Shops, not pairs." right={<Legend items={['footlocker', 'champs'].map((s) => ({ label: STORE[s].name, color: STORE[s].color }))} />} />
          <Marks label="Shops holding by shoe" className="min-h-0"><Table label="Shops holding by shoe" columns={columns} rows={list} getKey={(s) => s.code} maxHeight={620} minWidth={460} /></Marks>
          <p className="mt-2 text-label text-grey">A dash means no shops shown, or not listed. That is not the same as sold out.</p>
        </Card>
        <Card>
          <CardHeader icon={Ruler} title="And size by size?" line={`${shoe.name}, ${shoe.colour || shoe.code}`} right={<Legend items={['footlocker', 'champs'].map((s) => ({ label: STORE[s].name, color: STORE[s].color }))} />} />
          <div className="mb-2 grid place-items-center"><button type="button" onClick={() => openShoe(shoe.code)} aria-label={`Open ${shoe.name}`}><Photo src={shoe.image} name={shoe.name} size={150} /></button></div>
          <Columns label={`Shops holding ${shoe.name} by size`} height={420} format={(v) => v.toLocaleString('en-US')} empty="" groups={products.sizes.map((size) => ({ label: [size], bars: ['footlocker', 'champs'].map((store) => { const r = at(shoe, store); const v = r?.shopsHolding ? r.shopsHolding[size] ?? 0 : null; return { id: store, value: v, color: STORE[store].color, tip: { title: `${shoe.name}, size ${size}`, color: STORE[store].dark, photo: shoe.image, store: STORE[store].name, value: v ? `${v.toLocaleString('en-US')} shops` : v === 0 ? 'No shops shown' : 'Not listed', date: longDate(date), meaning: v ? 'Number of shops that hold this size, not pairs.' : v === 0 ? 'That is not the same as sold out.' : undefined }, open: () => openShoe(shoe.code) }; }) }))} />
          <p className="mt-auto pt-2 text-center text-label text-grey">Men's US size</p>
        </Card>
      </div>
    </>
  );
}

const KIND: Record<ShelfEvent['type'], { name: string; tone: 'red' | 'green' | 'gold' | 'blue' | 'grey'; icon: typeof XCircle }> = {
  sold_out: { name: 'Sold out', tone: 'red', icon: XCircle }, restock: { name: 'Back in stock', tone: 'green', icon: ArchiveRestore }, price_change: { name: 'New price', tone: 'gold', icon: ArrowDownRight }, new: { name: 'New', tone: 'blue', icon: Sparkles }, disappeared: { name: 'No longer listed', tone: 'grey', icon: EyeOff },
};
function SoldOut() {
  const { products, days, day } = useApp();
  const { data, loading } = useFiles('events', 'history');
  const [kind, setKind] = useChoice('event-kind', ['stock', 'all', 'sold_out', 'restock', 'price_change', 'new', 'disappeared'] as const);
  const [store, setStore] = useChoice('event-store', ['all', ...products.stores.map((s) => s.id)]);
  const [group] = useGroup();
  const all = useMemo(() => (data.events?.events ?? []).filter((e) => (store === 'all' || e.store === store) && inGroup(group, familyOf(products, e.family)?.group ?? 'Established')), [data.events, store, group, products]);
  if (loading) return <Loading />;
  const perDay = sizeEventsPerDay(all, days);
  const rows = all.filter((e) => kind === 'all' || (kind === 'stock' ? e.type === 'sold_out' || e.type === 'restock' : e.type === kind)).sort((a, b) => (a.at < b.at ? 1 : -1));
  const any = perDay.some((d) => d.soldOut || d.back);
  const columns: Column<ShelfEvent>[] = [
    { key: 'date', header: 'Date', width: 92, sort: (e) => e.at, render: (e) => <span className="tnum whitespace-nowrap font-medium">{shortDate(e.date)}</span> },
    { key: 'shoe', header: 'Shoe', sort: (e) => e.name, render: (e) => { const s = shoeOf(products, e.code); return s ? <ShoeLabel shoe={s} compact /> : <span className="flex items-center gap-3"><Photo src={familyPhoto(products, e.family)} name={e.name} size={40} /><span><span className="block font-semibold">{e.name}</span><span className="block text-label text-grey">{e.code}</span></span></span>; } },
    { key: 'store', header: 'Store', sort: (e) => STORE[e.store].name, render: (e) => <span className="flex items-center gap-1.5 whitespace-nowrap"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: STORE[e.store].color }} />{STORE[e.store].name}</span> },
    { key: 'type', header: 'What happened', sort: (e) => KIND[e.type].name, render: (e) => { const k = KIND[e.type]; const Icon = e.type === 'price_change' && (e.change ?? 0) > 0 ? ArrowUpRight : k.icon; return <Badge tone={k.tone}><Icon size={13} strokeWidth={2.5} />{e.type === 'price_change' ? ((e.change ?? 0) > 0 ? 'Price up' : 'Price down') : k.name}</Badge>; } },
    { key: 'what', header: 'Details', render: (e) => <span className="tnum text-slate">{e.type === 'price_change' ? `${money(e.from)} to ${money(e.to)}` : e.sizes?.length ? `${e.scope === 'whole_shoe' ? 'All our sizes, last ones: ' : `Size${e.sizes.length > 1 ? 's' : ''} `}${e.sizes.join(', ')}` : e.scope === 'new_colour' ? 'New colour' : e.scope === 'shoe_at_store' ? 'New at this store' : e.scope === 'back_at_store' ? 'Listed again' : 'Gone for 3 days'}</span> },
    { key: 'price', header: 'Price then', align: 'right', render: (e) => { const p = shoeOf(products, e.code) ? priceAt(data.history, e.code, e.store, e.date) : null; return p ? <span className="block whitespace-nowrap"><span className="tnum block font-semibold">{money(p.price)}</span><span className="block text-label text-grey">{offText(p.discount)}</span></span> : e.price != null ? <span className="tnum font-semibold">{money(e.price)}</span> : <span className="text-label text-grey">–</span>; } },
  ];
  return (
    <>
      <FilterRow>
        <Dropdown label="What happened" value={kind} onChange={setKind} options={[{ value: 'stock', label: 'Sold out and back' }, { value: 'sold_out', label: 'Sold out' }, { value: 'restock', label: 'Back in stock' }, { value: 'price_change', label: 'New price' }, { value: 'new', label: 'New' }, { value: 'disappeared', label: 'No longer listed' }, { value: 'all', label: 'Everything' }]} />
        <Dropdown label="Store" value={store} onChange={setStore} options={[{ value: 'all', label: 'All five stores' }, ...products.stores.map((s) => ({ value: s.id, label: STORE[s.id].name, color: STORE[s.id].color }))]} />
        <GroupFilter />
      </FilterRow>
      <div className="space-y-4">
        <Card>
          <CardHeader icon={ArchiveRestore} title="Are sizes selling out or coming back?" line="Number of sizes per day, our 20 shoes" right={<Legend items={[{ label: '✕ Sold out', color: SIZE_OUT }, { label: '✓ Back in stock', color: SIZE_IN }]} />} />
          {any ? <Columns stacked height={220} label="Sizes sold out and back per day" format={(v) => String(v)} everyLabel={Math.max(1, Math.ceil(days.length / 6))} groups={perDay.map((d) => ({ label: [shortDate(d.day)], bars: [{ id: 'out', value: d.soldOut, color: SIZE_OUT, tip: { title: 'Sold out', color: '#b42829', value: plural(d.soldOut, 'size'), date: longDate(d.day), meaning: 'Sizes that were in stock on the reading before.' } }, { id: 'back', value: d.back, color: SIZE_IN, tip: { title: 'Back in stock', color: '#087a19', value: plural(d.back, 'size'), date: longDate(d.day), meaning: 'Sizes that were sold out on the reading before.' } }] }))} />
            : <Empty icon={ArchiveRestore}>{day === 1 ? 'Today is day 1. From tomorrow we can see which sizes sell out and which come back.' : 'No size sold out or came back with these choices.'}</Empty>}
        </Card>
        {(rows.length > 0 || day > 1) && <Card>
          <CardHeader icon={Ruler} title="What happened, one by one?" line={`${plural(rows.length, 'line')}, newest first${rows.some((e) => e.extra) ? '. The extra shoes are only in this list' : ''}`} />
          {rows.length ? <Table label="Events" columns={columns} rows={rows} getKey={(e) => e.id} maxHeight={520} minWidth={860} /> : <Empty icon={Store}>Nothing here with these choices. Try "Everything".</Empty>}
        </Card>}
      </div>
    </>
  );
}
