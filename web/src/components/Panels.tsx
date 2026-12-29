import { Activity, CheckCircle2, CircleSlash, Clock, ExternalLink, Search, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { familyRows, numberFor, placeOn, storeShare } from '@shared/measure.mjs';
import type { Health, Shoe } from '../types';
import { useFiles } from '../lib/data';
import { GROUP, STORE } from '../lib/brand';
import { allShoes, familyOf, familyPhoto, useApp } from '../lib/app';
import { calcFor } from '../lib/calc';
import { easternTime, indiaTime, longDate, money, pct, shortDate, todayEastern } from '../lib/format';
import { CalcButton } from './CalcSheet';
import { Marks } from './charts/Hover';
import { CellBar } from './charts/Bars';
import { CodesByStore, ExtraTag, PricesByStore, ShoeLabel, SizesByStore } from './Shoe';
import { Badge, Loading } from './ui/Card';
import { Panel } from './ui/Panel';
import { Photo } from './ui/Photo';

const Box = ({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) => <section className="rounded-2xl border border-black/[0.05] bg-white p-4 shadow-card"><div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-title font-bold">{title}</h3>{right}</div>{children}</section>;

export function ShoeFacts({ shoe }: { shoe: Shoe }) {
  const { products, latest } = useApp();
  // the same date at several stores is written once, with the stores behind it
  const releases = new Map<string, string[]>();
  for (const s of products.stores) { const d = latest?.readings[`${shoe.code}|${s.id}`]?.storeReleaseDate; if (d) releases.set(d, [...(releases.get(d) ?? []), STORE[s.id].name]); }
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-text">
      {[['Style code', shoe.code], ['Original price', money(shoe.originalPrice)], ['Date listed by Nike', shoe.listedByNike ? longDate(shoe.listedByNike) : 'Not shown'], ['Group', GROUP[shoe.group].name]].map(([k, v]) => <div key={k}><dt className="text-label text-grey">{k}</dt><dd className="tnum font-semibold">{v}</dd></div>)}
      {releases.size > 0 && <div className="col-span-2"><dt className="text-label text-grey">Release date shown by the store</dt>{[...releases].map(([d, at]) => <dd key={d} className="tnum font-semibold">{longDate(d)} <span className="text-label font-normal text-grey">{at.join(', ')}</span></dd>)}</div>}
      {shoe.extra && <div className="col-span-2 flex flex-wrap items-center gap-2"><ExtraTag /><span className="text-label text-grey">Read every day, but in no average, trend or answer.</span></div>}
    </dl>
  );
}

export function ShoePanel({ shoe, onClose }: { shoe: Shoe; onClose: () => void }) {
  const { go } = useApp();
  const { data } = useFiles('dicks', 'coupons');
  const g = GROUP[shoe.group];
  return (
    <Panel title={shoe.name} sub={shoe.colour || shoe.code} color={g.dark} photo={<Photo src={shoe.image} name={shoe.name} size={52} />} onClose={onClose}>
      <div className="grid place-items-center rounded-2xl bg-white p-3 shadow-card"><Photo src={shoe.image} name={shoe.name} size={200} /></div>
      <Box title="The shoe"><ShoeFacts shoe={shoe} />{shoe.note && <p className="mt-3 text-label text-grey">{shoe.note}</p>}</Box>
      <Box title="What does it cost today?"><PricesByStore shoe={shoe} dicks={data.dicks} /></Box>
      <Box title="Which sizes are in stock?"><SizesByStore shoe={shoe} dicks={data.dicks} /></Box>
      <Box title="Can you use a code?"><CodesByStore shoe={shoe} coupons={data.coupons} /></Box>
      <button type="button" onClick={() => { onClose(); go(['shoe-finder', shoe.code]); }} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-text font-semibold text-white transition hover:brightness-110"><Search size={16} />See its price over time in the Shoe Finder</button>
    </Panel>
  );
}

export function FamilyPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { products, latest, date, start, openCalc } = useApp();
  const { data, loading } = useFiles('families', 'rankings', 'history');
  const f = familyOf(products, id)!; const g = GROUP[f.group];
  const shoes = allShoes(products).filter((s) => s.family === id);
  const rows = familyRows(data.families).filter((r) => r.family === id && r.date === date);
  const n = numberFor({ measure: 'sale', scope: { family: id }, products, families: data.families, date, start });
  const place = (s: string) => { const p = placeOn(data.rankings, s, id, date); return p === undefined ? 'Not read today' : p === null ? 'Not on first page' : `Number ${p}`; };
  return (
    <Panel title={f.name} sub={`${g.name}${f.familyLevelOnly ? ', shown but not counted in the group' : ''}`} color={g.dark} photo={<Photo src={familyPhoto(products, id)} name={f.name} size={52} />} onClose={onClose}>
      {loading ? <Loading /> : <>
        <Box title="How many colours are on sale?" right={<CalcButton what={f.name} onClick={() => openCalc(calcFor({ measure: 'sale', scope: { family: id }, products, families: data.families, latest, date, start }))} />}>
          <p className="mb-3 text-text text-slate"><span className="text-title font-bold text-ink">{pct(n.value)}</span> on sale, average of the stores below.</p>
          <Marks className="space-y-1.5">
            {products.stores.map((s) => {
              const r = rows.find((x) => x.store === s.id); if (!r) return null;
              const v = storeShare(r); const c = STORE[s.id];
              return (
                <div key={s.id} className="flex items-center gap-2">
                  <a href={data.families?.sources[`${id}|${s.id}`]} target="_blank" rel="noopener noreferrer" className="flex w-[112px] shrink-0 items-center gap-1 text-label font-medium hover:text-brand hover:underline">{c.name}<ExternalLink size={12} className="shrink-0 text-grey" /></a>
                  <div className="min-w-0 flex-1"><CellBar value={v.value} color={c.color} text={v.value === null ? '–' : pct(v.value)} tip={{ title: f.name, color: c.dark, photo: familyPhoto(products, id), store: c.name, value: v.value === null ? 'Left out' : `${pct(v.value)} on sale`, date: longDate(date), meaning: v.value === null ? `Left out: ${v.reason}.` : `${r.onDiscount} of ${r.available} available colours are on sale.${r.partial ? ' The page shows only part of the range.' : ''}` }} /></div>
                </div>
              );
            })}
          </Marks>
        </Box>
        <Box title="Place on best-seller page"><dl className="grid grid-cols-2 gap-4">{['nike', 'footlocker'].map((s) => <div key={s}><dt className="text-label text-grey">{STORE[s].name}</dt><dd className="font-semibold">{place(s)}</dd></div>)}</dl></Box>
        <Box title="Shoes we follow every day">{shoes.length ? <div className="space-y-2">{shoes.map((s) => <ShoeLabel key={s.code} shoe={s} size={48} />)}</div> : <p className="text-text text-slate">None. For this family we only count colours and prices.</p>}</Box>
      </>}
    </Panel>
  );
}

const BY: Record<string, string> = { schedule: 'the timer', workflow_dispatch: 'the button', push: 'a push' };
/** When today's full reading was made, and what started it. A push never counts as the full reading. */
function FullReading({ health: { date, fullReading: full, lastRun: last } }: { health: Health }) {
  const today = date === todayEastern(); const by = (t: string) => BY[t] ?? 'hand';
  const head = !today ? 'No reading yet today' : full ? `Today's full reading: ${indiaTime(full.finishedAt, date)}` : "Today's full reading: not yet";
  const words = !today ? (full ? `Last full reading: ${shortDate(date)}, ${indiaTime(full.finishedAt, date)}. Started by ${by(full.trigger)}.` : `The last day we read is ${shortDate(date)}.`)
    : full ? `Started by ${by(full.trigger)}.` : last ? `Read so far at ${indiaTime(last.finishedAt, date)}, started by ${by(last.trigger)}.` : '';
  return <div className="mb-1 flex items-start gap-3 border-b border-line pb-3"><Clock size={20} className="mt-0.5 shrink-0 text-brand" /><div className="min-w-0 flex-1"><div className="tnum font-semibold">{head}</div>{words && <p className="tnum text-label text-slate">{words}</p>}</div></div>;
}

export function HealthPanel({ onClose }: { onClose: () => void }) {
  const { health, products, day, start } = useApp();
  const { data } = useFiles('past', 'report');
  const d = health?.dicks; const text = data.report;
  const refused = (health?.otherStores?.stores ?? []).filter((s) => !/dick/i.test(s.store));
  const row = (name: string, color: string, ok: boolean, words: string, last: string | null | undefined, key: string, mostly = false) => (
    <li key={key} className="flex items-start gap-3 py-2.5">
      {ok ? <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-[#0a8f1f]" /> : <TriangleAlert size={20} className="mt-0.5 shrink-0 text-[#b84a10]" />}
      <div className="min-w-0 flex-1"><div className="flex items-center gap-2 font-semibold"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />{name}<Badge tone={ok ? 'green' : 'gold'}>{ok ? 'Read well' : mostly ? 'Partly read' : 'Problem'}</Badge></div><p className="text-label text-slate">{words}</p><p className="tnum text-label text-grey">Last good reading: {easternTime(last)}</p></div>
    </li>
  );
  return (
    <Panel title="Data health" sub="We track prices and sizes, not sales." color="#0b2a5b" photo={<span className="grid h-10 w-10 place-items-center rounded-xl bg-white/15"><Activity size={20} /></span>} onClose={onClose}>
      <Box title="Our five stores">{health && <FullReading health={health} />}{health ? <ul className="divide-y divide-line">{products.stores.map((s) => { const h = health.stores[s.id]; return h ? row(h.name, STORE[s.id].color, h.ok, `${h.received} of ${h.expected} shoes${h.extraExpected ? ` (+ ${h.extraReceived ?? 0} of ${h.extraExpected} extra)` : ''} and ${h.familiesReceived} of ${h.familiesExpected} families read today.`, h.lastGoodAt, s.id) : null; })}</ul> : <p className="text-text text-slate">The health file could not be opened. Please try again later.</p>}</Box>
      {d && <Box title="Dick's, shown apart"><ul>{row(d.name, STORE.dicks.color, d.ok && d.familiesReceived === d.familiesExpected, `${d.familiesReceived} of ${d.familiesExpected} family pages read today. ${d.shoesConfirmed} of our 20 shoes confirmed.`, d.lastGoodAt, 'dicks', d.readToday && d.familiesReceived * 2 > d.familiesExpected)}</ul><p className="mt-1 text-label text-grey">We started reading Dick's later, so it is in no average and no trend.</p></Box>}
      {health?.outside && <Box title="Extra sources, shown apart"><ul className="divide-y divide-line">{Object.entries(health.outside).map(([k, s]) => s.ok === null
        ? <li key={k} className="flex items-start gap-3 py-2.5"><CircleSlash size={20} className="mt-0.5 shrink-0 text-grey" /><div className="min-w-0 flex-1"><div className="flex items-center gap-2 font-semibold">{s.name}<Badge>Not connected</Badge></div><p className="text-label text-grey">JD Sports and Finish Line prices, and Google searches.</p></div></li>
        : row(s.name, '#75829a', s.ok, s.message, s.lastGoodAt, k, s.badDays < 3))}</ul></Box>}
      <Box title="Who wrote the report texts?"><p className="text-text text-slate">{!text ? 'The report file is not there yet. The page uses fixed sentences.' : text.by === 'ai' ? `An AI model wrote the short texts. Our code filled in and checked every number and every "fell" or "rose".` : 'Fixed sentences, made by our own rules.'}</p>{text && <p className="tnum mt-1 text-label text-grey">Written: {easternTime(text.writtenAt)}{text.model ? <span className="block break-words">Model: {text.model}</span> : null}</p>}<p className="mt-1 text-label text-grey">The answers ("Getting better", "Mixed" and so on) always come from fixed rules, never from AI.</p></Box>
      <Box title="Stores that refused"><ul className="space-y-2">{refused.map((s) => <li key={s.store} className="flex items-start gap-3"><CircleSlash size={18} className="mt-0.5 shrink-0 text-grey" /><div><span className="font-semibold">{s.store}</span><p className="text-label text-grey">Does not let us read its pages. No numbers from this store.</p></div></li>)}</ul></Box>
      <Box title="How we count">
        <ul className="list-disc space-y-1.5 pl-4 text-text text-slate marker:text-brand">
          <li>We read public store pages once a day, since {longDate(start)}. Today is day {day}.</li>
          <li>We track prices and sizes, not sales. We never know how many pairs were sold.</li>
          <li>On sale means below the original price. Every store counts the same.</li>
          <li>Codes and coupons are shown beside the price. We never take them off.</li>
          <li>"Bought in 7 days" is Foot Locker's own label. It is not a sales number, and we never add labels up.</li>
          <li>Sizes in stock: 9 men's sizes, US 8 to 12.</li>
          <li>If a page fails, we leave a gap. A failed page is never "sold out".</li>
          <li>Some store pages show only part of the range. We compare shares, never the number of colours.</li>
          {data.past?.status === 'failed' && <li>Old saved prices from before day 1 could not be opened, so history starts on day 1.</li>}
        </ul>
      </Box>
    </Panel>
  );
}
