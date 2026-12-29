import { useMemo } from 'react';
import { CalendarDays, CircleSlash, ExternalLink, Grid3x3, LineChart, Search, Store, Tags, TicketPercent } from 'lucide-react';
import { BANDS, CODE_WORDS, bandOf, buildItems, codeStatus, dicksShare, familyRows, lineOf, numberFor, type DicksRow, type FamilyRow } from '@shared/measure.mjs';
import type { Family, Shoe, StoreOffer } from '../types';
import { useFiles } from '../lib/data';
import { BAND, GROUP, STORE } from '../lib/brand';
import { allShoes, familyPhoto, growing, shoesTitle, useApp } from '../lib/app';
import { calcFor } from '../lib/calc';
import { longDate, money, pct, shortDate } from '../lib/format';
import { useChoice, usePhone, useSub } from '../lib/state';
import { CalcButton } from '../components/CalcSheet';
import { GroupFilter, groupLegend, inGroup, useGroup } from '../components/Filters';
import { CODE_LOOK, CodeCell, FamilyLabel, PriceCell, ShoeLabel } from '../components/Shoe';
import { CellBar } from '../components/charts/Bars';
import { Legend } from '../components/charts/ChartBase';
import { Marks, useMark } from '../components/charts/Hover';
import { Lines } from '../components/charts/Lines';
import { Card, CardHeader, Empty, Loading } from '../components/ui/Card';
import { FilterRow, Segmented } from '../components/ui/Controls';
import { Photo } from '../components/ui/Photo';
import { ScrollBox } from '../components/ui/ScrollBox';
import { Table, type Column } from '../components/ui/Table';
import { SubTabs } from '../components/ui/Tabs';

const bandLegend = BANDS.map((b) => ({ label: b.label, color: BAND[b.id].bg }));
const SUBS = ['today', 'over-time', 'coupons'] as const;

export default function Discounts({ route }: { route: string[] }) {
  const { go } = useApp();
  const [sub, setSub] = useSub('discounts', route, SUBS, go);
  return (
    <>
      <SubTabs active={sub} onChange={setSub} tabs={[{ key: 'today', label: 'Today', icon: Grid3x3 }, { key: 'over-time', label: 'Over time', icon: LineChart }, { key: 'coupons', label: 'Coupons', icon: TicketPercent }]} />
      {sub === 'today' ? <Today /> : sub === 'over-time' ? <OverTime /> : <CouponsView />}
    </>
  );
}

function Today() {
  const { products, latest } = useApp();
  const [level, setLevel] = useChoice('discount-level', ['shoes', 'families'] as const);
  const [group] = useGroup();
  const shoes = allShoes(products).filter((s) => inGroup(group, s.group));
  const columns: Column<Shoe>[] = [
    { key: 'shoe', header: 'Shoe', sort: (s) => `${s.name} ${s.code}`, render: (s) => <ShoeLabel shoe={s} compact /> },
    ...products.stores.map((st): Column<Shoe> => ({ key: st.id, header: STORE[st.id].name, align: 'center', plain: true, sort: (s) => { const r = latest?.readings[`${s.code}|${st.id}`]; return r?.status === 'in_stock' ? r.discount ?? null : null; }, render: (s) => <div className="p-0.5"><PriceCell shoe={s} store={st.id} r={latest?.readings[`${s.code}|${st.id}`]} /></div> })),
  ];
  return (
    <>
      <FilterRow><GroupFilter /><Segmented label="Show" value={level} onChange={setLevel} options={[{ value: 'shoes', label: shoesTitle(products) }, { value: 'families', label: 'Whole families' }]} /></FilterRow>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card>
          <CardHeader icon={Tags} title={level === 'shoes' ? 'Which shoes are cheaper today?' : 'Which families are cheaper today?'} line={level === 'shoes' ? 'Price today and how much is taken off' : 'Average discount over all colours, and how many are on sale'} />
          <Legend className="mb-3" items={bandLegend} />
          {level === 'shoes' ? <Marks label="Price by shoe and store" className="min-h-0"><Table label="Price by shoe and store" columns={columns} rows={shoes} getKey={(s) => s.code} maxHeight={690} minWidth={620} /></Marks> : <FamilyGrid />}
        </Card>
        <div className="flex min-w-0 flex-col gap-4 [&>:first-child]:flex-1"><DicksCard /><GoogleCard /></div>
      </div>
    </>
  );
}

function FamilyGrid() {
  const { products, date, openFamily } = useApp();
  const { data, loading } = useFiles('families');
  const [group] = useGroup();
  const mark = useMark();
  if (loading) return <Loading />;
  const rows = familyRows(data.families).filter((r) => r.date === date);
  const at = (f: string, s: string) => rows.find((r) => r.family === f && r.store === s);
  const cell = (f: Family, store: string, r?: FamilyRow) => {
    const ok = r?.status === 'ok' && !!r.available;
    const band = ok ? bandOf(r!.averageDiscountAllColours) : null;
    const none = !r ? 'Not sold here' : r.status !== 'ok' ? 'Not read today' : r.listed ? 'All sold out' : 'None listed';
    const off = ok ? Math.round((r!.averageDiscountAllColours ?? 0) * 100) : 0;
    return (
      <div className="p-0.5">
        <div {...mark({ title: f.name, color: GROUP[f.group].dark, photo: familyPhoto(products, f.id), store: STORE[store].name, value: ok ? `${r!.onDiscount} of ${r!.available} on sale` : none, date: longDate(date), rows: ok ? [{ label: 'Average discount, all colours', value: pct(r!.averageDiscountAllColours) }, ...(r!.averageDiscount !== null ? [{ label: 'Average, on-sale colours only', value: pct(r!.averageDiscount) }] : [])] : undefined, meaning: r?.partial ? 'The page shows only part of the range. Compare shares, not the number of colours.' : ok && r!.available! < 3 ? 'Fewer than 3 colours, so it is left out of the averages.' : undefined }, () => openFamily(f.id))}
          className={`flex h-[50px] w-full min-w-[92px] flex-col items-center justify-center rounded-lg px-1 transition hover:brightness-95 ${band ? '' : 'border border-dashed border-faint bg-white'}`} style={band ? { background: BAND[band.id].bg, color: BAND[band.id].ink } : { color: '#5b667a' }}>
          {band ? <><span className="tnum text-text font-bold">{off < 1 ? 'Full price' : `${off}% off`}</span><span className="tnum text-label">{r!.onDiscount} of {r!.available}{r!.partial ? ', partial' : ''}</span></> : <span className="text-label font-medium">{none}</span>}
        </div>
      </div>
    );
  };
  const columns: Column<Family>[] = [
    { key: 'f', header: 'Shoe family', sort: (f) => f.name, render: (f) => <FamilyLabel id={f.id} compact /> },
    ...products.stores.map((s): Column<Family> => ({ key: s.id, header: STORE[s.id].name, align: 'center', plain: true, sort: (f) => { const r = at(f.id, s.id); return r?.available ? r.averageDiscountAllColours : null; }, render: (f) => cell(f, s.id, at(f.id, s.id)) })),
  ];
  return <Marks label="Discount by family and store"><Table label="Discount by family and store" columns={columns} rows={products.families.filter((f) => inGroup(group, f.group))} getKey={(f) => f.id} maxHeight={690} minWidth={680} /><p className="mt-2 text-label text-grey">"Partial" means the store's page shows only part of its range.</p></Marks>;
}

function DicksCard() {
  const { products } = useApp();
  const { data, loading } = useFiles('dicks');
  const [group] = useGroup();
  const d = data.dicks;
  const rows = (d?.rows ?? []).map((r) => Object.fromEntries(d!.columns.map((c, i) => [c, r[i]])) as unknown as DicksRow).filter((r) => r.date === d!.date);
  const families = products.families.filter((f) => !f.familyLevelOnly && inGroup(group, f.group));
  return (
    <Card>
      <CardHeader icon={Store} accent={STORE.dicks.dark} title="And at Dick's?" line="Shown apart, in no average or trend" />
      {loading ? <Loading /> : !d?.date ? <Empty icon={Store}>No reading from Dick's yet.</Empty> : (
        <Marks label="Colours on sale at Dick's" className="flex flex-1 flex-col justify-between gap-2.5">
          {families.map((f) => {
            const r = rows.find((x) => x.family === f.id); const s = dicksShare(r);
            const text = s.value === null ? '–' : pct(s.value);
            return (
              <div key={f.id}>
                <div className="flex items-center gap-2"><Photo src={familyPhoto(products, f.id)} name={f.name} size={36} />
                  <div className="min-w-0 flex-1"><div className="text-label font-medium text-ink">{f.name}</div><CellBar value={s.value} color={STORE.dicks.color} text={text} tip={{ title: f.name, color: STORE.dicks.dark, photo: familyPhoto(products, f.id), store: "Dick's", value: s.value === null ? 'No number' : `${text} on sale`, date: longDate(d.date!), meaning: s.value === null ? `Reason: ${s.reason}.` : `${r!.onSale} of ${s.known} colours that can be bought online are on sale.${r!.saleUnknown ? ` For ${r!.saleUnknown} more the page shows no original price.` : ''}` }} /></div>
                </div>
              </div>
            );
          })}
          <p className="border-t border-line pt-2 text-label text-grey">Share of colours on sale, {shortDate(d.date)}. A dash means no number we can trust.</p>
        </Marks>
      )}
    </Card>
  );
}

/** Prices of two more stores, as Google shows them. Only a price and its date: no sizes, no stock, in no average. */
function GoogleCard() {
  const { products, openShoe } = useApp();
  const { data } = useFiles('google');
  const [group] = useGroup();
  const mark = useMark();
  const g = data.google;
  const stores = g?.connected ? g.stores.filter((s) => s.status === 'ok') : [];
  const state = !g?.connected ? 'Not connected' : g.stores.some((s) => s.status === 'trial') ? 'Being tested' : stores.length ? null : 'Not available';
  const rows = allShoes(products).filter((s) => inGroup(group, s.group) && stores.some((x) => g!.prices[`${s.code}|${x.id}`]?.price));
  return (
    <Card>
      <CardHeader icon={Search} accent="#5b667a" title="JD Sports and Finish Line?" line="Price shown on Google, in no average" />
      {state ? <p className="inline-flex items-center gap-1.5 text-text text-grey"><CircleSlash size={15} />{state}</p> : <Marks label="Prices shown on Google" className="max-h-[300px] space-y-1.5 overflow-y-auto">
        {rows.map((s) => <div key={s.code} className="flex items-center gap-2"><Photo src={s.image} name={s.name} size={32} /><span className="min-w-0 flex-1 text-label"><span className="block truncate font-medium text-ink">{s.name}</span>{stores.map((x) => { const p = g!.prices[`${s.code}|${x.id}`]; return p?.price ? <span key={x.id} {...mark({ title: s.name, color: '#4a566b', photo: s.image, store: `${x.name}, price shown on Google`, value: money(p.price), date: longDate(p.date), meaning: `Matched by ${p.matchedBy}. We see no sizes and no stock there.` }, () => openShoe(s.code))} className="tnum mr-2 inline-block rounded text-slate">{x.name} <b className="text-ink">{money(p.price)}</b>, {shortDate(p.date)}</span> : null; })}</span></div>)}
        {!rows.length && <p className="text-text text-grey">No sure price with these choices.</p>}
      </Marks>}
    </Card>
  );
}

function OverTime() {
  const app = useApp();
  const { products, latest, days, date, start, day, openCalc, openFamily } = app;
  const { data, loading } = useFiles('families');
  const [view, setView] = useChoice('time-view', ['lines', 'calendar'] as const);
  const [group] = useGroup();
  const mark = useMark();
  const list = products.families.filter((f) => inGroup(group, f.group));
  const lines = useMemo(() => new Map(products.families.map((f) => [f.id, lineOf(buildItems({ measure: 'sale', scope: { family: f.id }, products, families: data.families }), days)])), [products, data.families, days]);
  const small = usePhone();
  if (loading) return <Loading />;
  const today = (f: Family) => numberFor({ measure: 'sale', scope: { family: f.id }, products, families: data.families, date, start }).value;
  const tipOf = (f: Family, i: number) => { const v = lines.get(f.id)!.points[i].value; return { title: f.name, color: GROUP[f.group].dark, photo: familyPhoto(products, f.id), store: 'Average of our main stores', value: v === null ? 'No number' : `${pct(v)} on sale`, date: longDate(days[i]), meaning: v === null ? 'At least one store could not be read, so we leave a gap.' : `${Math.round(v * 100)} of every 100 colours are below the original price.` }; };
  const wide = Math.max(18, Math.min(56, 760 / Math.max(14, days.length)));
  return (
    <>
      <FilterRow><GroupFilter /><Segmented label="Show as" value={view} onChange={setView} options={[{ value: 'lines', label: 'Lines' }, { value: 'calendar', label: 'Calendar grid' }]} /></FilterRow>
      <Card>
        <CardHeader icon={view === 'lines' ? LineChart : CalendarDays} title="Are more colours going on sale?" line="Share of colours on sale, each day, same stores every day" right={<Legend items={groupLegend(list)} />} />
        {view === 'lines' ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 xl:grid-cols-4">
              {list.map((f) => {
                const number = <span className="flex shrink-0 items-center gap-1.5"><span className="tnum text-title font-bold">{pct(today(f))}</span><CalcButton what={f.name} onClick={() => openCalc(calcFor({ measure: 'sale', scope: { family: f.id }, products, families: data.families, latest, date, start }))} /></span>;
                return (
                  <div key={f.id} className="flex min-w-0 flex-col rounded-xl border border-line bg-rowB p-2 sm:p-3">
                    {small ? <><button type="button" onClick={() => openFamily(f.id)} className="flex min-h-[32px] items-center gap-1.5 text-left text-label font-semibold text-ink"><Photo src={familyPhoto(products, f.id)} name={f.name} size={28} />{f.name}</button><div className="mb-0.5 mt-1">{number}</div></>
                      : <div className="mb-1 flex items-center justify-between gap-2"><FamilyLabel id={f.id} size={36} />{number}</div>}
                    <div className="mt-auto"><Lines label={`${f.name}: share on sale`} days={days} height={small ? 104 : 132} min={0} max={1} ticks={[0, 0.5, 1]} format={(n) => pct(n)} growing={growing(day)} series={[{ id: f.id, label: f.name, color: GROUP[f.group].color, dark: GROUP[f.group].dark, values: lines.get(f.id)!.points.map((p) => p.value), tip: (i) => tipOf(f, i), open: () => openFamily(f.id) }]} /></div>
                  </div>
                );
              })}
            </div>
            {small && days.length < 8 && <p className="mt-2 text-label text-grey">{growing(day, 'chart')}.</p>}
          </>
        ) : (
          <ScrollBox newestFirst className="pb-1"><Marks label="Share on sale by day" className="w-max min-w-full">
            <table className="border-separate border-spacing-[3px]">
              <thead><tr><th className="sticky left-0 z-10 bg-white" />{days.map((d, i) => <th key={d} data-newest={i === days.length - 1 || undefined} className="h-6 p-0 text-left text-label font-medium text-grey" style={{ minWidth: wide }}>{i % Math.max(1, Math.ceil(days.length / 6)) === 0 ? <span className="block w-0 whitespace-nowrap">{shortDate(d)}</span> : null}</th>)}</tr></thead>
              <tbody>{list.map((f) => (
                <tr key={f.id}><th scope="row" className="sticky left-0 z-10 bg-white pr-2 text-left font-normal"><FamilyLabel id={f.id} size={36} compact /></th>
                  {lines.get(f.id)!.points.map((p, i) => (
                    <td key={p.date} className="p-0"><div {...mark(tipOf(f, i), () => openFamily(f.id))} className={`tnum grid h-9 place-items-center rounded-md text-label font-semibold ${p.value === null ? 'border border-dashed border-faint bg-white' : ''}`} style={p.value === null ? undefined : { background: tint(GROUP[f.group].color, 0.08 + 0.72 * p.value) }}>{wide >= 34 && p.value !== null ? pct(p.value) : ''}</div></td>
                  ))}
                  {Array.from({ length: Math.max(0, 14 - days.length) }, (_, i) => <td key={`next${i}`} aria-hidden className="p-0"><div className="h-9 rounded-md bg-soft" style={{ width: wide }} /></td>)}
                </tr>))}
              </tbody>
            </table>
          </Marks></ScrollBox>
        )}
        {view === 'calendar' && (
            <p className="mt-2 text-label text-grey">Darker means more on sale. A dashed box is a day without a full reading.{days.length < 8 ? ` ${growing(day, 'grid')}.` : ''}</p>
        )}
      </Card>
    </>
  );
}
const UNKNOWN = '1px dashed #8b97ab';
/** Codes and coupons: today's offer per store in its own words, then which of our shoes a code may work on. */
function CouponsView() {
  const { products, latest } = useApp();
  const { data, loading } = useFiles('coupons');
  const [group] = useGroup();
  if (loading) return <Loading />;
  const offers = data.coupons?.offers ?? {};
  const shoes = allShoes(products).filter((s) => inGroup(group, s.group));
  const rank = { yes: 0, unknown: 1, no: 2 };
  const columns: Column<Shoe>[] = [
    { key: 'shoe', header: 'Shoe', sort: (s) => `${s.name} ${s.code}`, render: (s) => <ShoeLabel shoe={s} compact /> },
    ...products.stores.map((st): Column<Shoe> => { const at = (s: Shoe) => latest?.readings[`${s.code}|${st.id}`]; return { key: st.id, header: STORE[st.id].name, align: 'center', plain: true, sort: (s) => { const c = codeStatus(at(s)); return c ? rank[c] : null; }, render: (s) => <div className="p-0.5"><CodeCell shoe={s} store={st.id} r={at(s)} offer={offers[st.id]} /></div> }; }),
  ];
  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{products.stores.map((s) => <OfferCard key={s.id} store={s.id} offer={offers[s.id]} />)}</div>
      <FilterRow><GroupFilter /></FilterRow>
      <Card>
        <CardHeader icon={TicketPercent} title="Can a code make it cheaper?" line="What each store says about codes. Shelf prices stay as they are" right={<div className="flex flex-wrap gap-x-4 gap-y-1">{(['yes', 'no', 'unknown'] as const).map((k) => { const I = CODE_LOOK[k].icon; return <span key={k} className="inline-flex items-center gap-1.5 text-label text-slate"><span className="grid h-5 w-5 place-items-center rounded" style={{ background: CODE_LOOK[k].bg, color: CODE_LOOK[k].ink, border: k === 'unknown' ? UNKNOWN : undefined }}><I size={13} strokeWidth={2.4} /></span>{CODE_WORDS[k]}</span>; })}</div>} />
        <Marks label="Codes by shoe and store" className="min-h-0"><Table label="Codes by shoe and store" columns={columns} rows={shoes} getKey={(s) => s.code} maxHeight={600} minWidth={760} /></Marks>
      </Card>
    </>
  );
}
function OfferCard({ store, offer }: { store: string; offer?: StoreOffer }) {
  const c = STORE[store]; const first = offer?.offers?.[0]; const codes = (offer?.offers ?? []).filter((o) => o.code).sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0));
  const read = offer?.status === 'ok';
  return (
    <Card className="!p-4">
      <div className="mb-2 flex items-center justify-between gap-2"><span className="flex items-center gap-1.5 text-text font-bold text-ink"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.color }} />{c.name}</span>{offer?.url && <a href={offer.url} target="_blank" rel="noopener noreferrer" aria-label={`Open the offer page of ${c.name}`} className="text-grey hover:text-brand"><ExternalLink size={14} /></a>}</div>
      {!read ? <p className="text-text text-grey">Not read today.{offer?.lastGood?.words ? ` On ${shortDate(offer.lastGood.date)}: "${offer.lastGood.words}"` : ''}</p>
        : !first ? <p className="text-text text-slate">No offer for everybody today.{offer.personalOffers && <span className="block text-label text-grey">Only personal ones, for example for students.</span>}</p>
          : <>
            <p className="break-words text-text text-slate">"{first.words}"</p>
            {codes.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{codes.map((o) => <span key={o.code} className="tnum inline-flex items-center gap-1 rounded-md border border-dashed border-brand/50 bg-[#eef4fd] px-1.5 py-0.5 text-label font-semibold text-[#134a90]">{o.code}{o.percent && !o.code!.endsWith(String(o.percent)) ? `, ${o.percent}%` : ''}</span>)}</div>}
            <p className="mt-auto pt-2 text-label text-grey">{codes.length ? '' : 'No code. '}{first.worksOn ? `For ${first.worksOn}. ` : ''}{first.conditions.filter((x) => !/select styles/i.test(x)).join(', ') || (first.worksOn ? '' : 'No conditions shown.')}</p>
          </>}
    </Card>
  );
}
/** Mixes a colour with white. */
function tint(hex: string, part: number) { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return `rgb(${c.map((x) => Math.round(255 - (255 - x) * part)).join(',')})`; }
