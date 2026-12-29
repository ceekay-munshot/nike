import { Ban, Check, ExternalLink, HelpCircle, Minus, TicketPercent, X } from 'lucide-react';
import { CODE_WORDS, bandOf, codeStatus, couponWords, priceWithCode, shelfWords, type CodeStatus } from '@shared/measure.mjs';
import type { Coupons, Dicks, Reading, Shoe, StoreOffer } from '../types';
import { BAND, SIZE_IN, SIZE_OUT, STORE } from '../lib/brand';
import { STATUS, familyOf, familyPhoto, soldAt, useApp } from '../lib/app';
import { longDate, money, offText, shortDate, soft } from '../lib/format';
import { Marks, useMark, type Tip } from './charts/Hover';
import { Badge } from './ui/Card';
import { Photo } from './ui/Photo';

/** Marks a shoe that is shown, but in no average, trend or answer. */
export const ExtraTag = () => <Badge>Extra</Badge>;
/** Photo and name of one of our shoes. A click opens its details. */
export function ShoeLabel({ shoe, size = 40, compact = false, note }: { shoe: Shoe; size?: number; compact?: boolean; note?: string }) {
  const { openShoe } = useApp();
  return (
    <button type="button" onClick={() => openShoe(shoe.code)} className={`group flex items-center gap-2 text-left sm:gap-3 ${compact ? 'w-[132px] sm:w-[236px]' : ''}`}>
      <Photo src={shoe.image} name={shoe.name} size={size} />
      <span className="min-w-0"><span className="block text-text font-semibold text-ink group-hover:text-brand group-hover:underline">{shoe.name}</span><span className="block text-label text-grey">{soft(shoe.colour || shoe.code)}</span>{shoe.extra && <span className="mt-0.5 inline-flex"><ExtraTag /></span>}{note && <span className="block text-label text-grey">{note}</span>}</span>
    </button>
  );
}
export function FamilyLabel({ id, size = 40, line, compact = false }: { id: string; size?: number; line?: string; compact?: boolean }) {
  const { products, openFamily } = useApp();
  const f = familyOf(products, id)!;
  return (
    <button type="button" onClick={() => openFamily(id)} className={`group flex items-center gap-2 text-left sm:gap-3 ${compact ? 'w-[132px] sm:w-max' : ''}`}>
      <Photo src={familyPhoto(products, id)} name={f.name} size={size} />
      <span className="min-w-0"><span className="block text-text font-semibold text-ink group-hover:text-brand group-hover:underline">{f.name}</span>{line && <span className="block text-label text-grey">{line}</span>}</span>
    </button>
  );
}

export const priceTip = (shoe: Shoe, store: string, r: Reading | undefined, date: string, color: string): Tip => {
  const base = { title: shoe.name, color, photo: shoe.image, store: `${STORE[store].name} · ${shoe.colour || shoe.code}`, date: longDate(date) };
  if (!r) return { ...base, value: 'No reading' };
  if (r.status === 'in_stock') return { ...base, value: `${money(r.price)} · ${offText(r.discount)}`, rows: [{ label: 'Our original price', value: money(shoe.originalPrice) }, { label: 'Sizes in stock', value: `${r.sizesIn?.length ?? 0} of 9` }], meaning: strange(r) ? 'Unusual price. We check it by hand.' : r.coupon ? `The store also shows a coupon (${couponWords(r)}). We never take it off the price.` : shelfWords({ status: r.status, sizes: r.sizes, discount: r.discount }) };
  if (r.status === 'sold_out') return { ...base, value: 'Sold out', meaning: r.otherSizesIn?.length ? `None of our 9 sizes can be bought. Other sizes are still there: ${r.otherSizesIn.slice(0, 5).join(', ')}.` : 'None of our 9 sizes can be bought.' };
  if (r.status === 'not_listed') return { ...base, value: 'Not listed', meaning: r.disappearedOn ? `The store stopped listing it (since ${shortDate(r.disappearedOn)}).` : 'The store does not have this shoe.' };
  return { ...base, value: 'Not read today', meaning: r.lastGood ? `Last good reading, ${shortDate(r.lastGood.date)}: ${r.lastGood.status === 'in_stock' ? money(r.lastGood.price) : STATUS[r.lastGood.status]?.toLowerCase()}.` : 'We could not open the page. This does not mean sold out.' };
};
export const strange = (r?: Reading) => !!r?.flags?.some((f) => f === 'over_70_percent_off' || f === 'price_moved_over_50_percent');

/** One price cell: colour of the discount, price, and the words. Never colour alone. */
export function PriceCell({ shoe, store, r, tall = true }: { shoe: Shoe; store: string; r?: Reading; tall?: boolean }) {
  const { date, openShoe } = useApp();
  const mark = useMark();
  const band = r?.status === 'in_stock' ? bandOf(r.discount) : null;
  const look = band ? BAND[band.id] : r?.status === 'sold_out' ? { bg: '#e3e8f1', ink: '#3a465c' } : { bg: '#ffffff', ink: '#5b667a' };
  return (
    <div {...mark(priceTip(shoe, store, r, date, '#0b2a5b'), () => openShoe(shoe.code))} className={`flex w-full min-w-[84px] flex-col items-center justify-center rounded-lg px-1.5 transition hover:brightness-95 ${tall ? 'h-[46px]' : 'h-10'} ${band || r?.status === 'sold_out' ? '' : 'border border-dashed border-faint'}`} style={{ background: look.bg, color: look.ink }}>
      {band ? <><span className="tnum text-text font-bold">{money(r!.price)}{strange(r) && ' (!)'}</span><span className="text-label">{offText(r!.discount) === 'Above our original price' ? 'Full price' : offText(r!.discount)}</span></>
        : <span className="inline-flex items-center gap-1 text-label font-medium">{r?.status === 'sold_out' && <X size={13} strokeWidth={2.6} />}{STATUS[r?.status ?? 'error'] ?? 'Not read today'}</span>}
    </div>
  );
}

const LEVEL: Record<string, string> = { HIGH: 'high', MEDIUM: 'medium', LOW: 'low', OOS: 'none' };
export function sizeWords(r: Reading | undefined, store: string, size: string): string | undefined {
  if (r?.shopsHolding && size in r.shopsHolding) { const n = r.shopsHolding[size]; return n ? `${n.toLocaleString('en-US')} shops hold this size` : 'No shops shown. That is not the same as sold out.'; }
  const level = store === 'nike' && r?.stockLevels?.[size];
  return level ? `Nike says its stock of this size is ${LEVEL[level] ?? level.toLowerCase()}.` : undefined;
}
/** One size: tick, cross, or a light grey dash. */
export function SizeCell({ state, tip, open, small = false }: { state: string; tip: Tip; open?: () => void; small?: boolean }) {
  const mark = useMark();
  const look = state === '1' ? { bg: SIZE_IN, icon: Check } : state === '0' ? { bg: SIZE_OUT, icon: X } : { bg: '#e3e8f1', icon: Minus };
  const Icon = look.icon;
  return <div {...mark(tip, open)} className={`mx-auto grid w-full place-items-center rounded-md transition hover:brightness-95 ${small ? 'h-7 min-w-[24px]' : 'h-8 min-w-[24px] sm:min-w-[30px]'}`} style={{ background: look.bg, color: state === '1' || state === '0' ? '#fff' : '#5b667a' }}><Icon size={16} strokeWidth={3} /></div>;
}
export const SIZE_WORD: Record<string, string> = { 1: 'In stock', 0: 'Sold out', '-': 'Not offered', '?': 'Stock not shown' };

/** Sizes of one shoe at every store that lists it. */
export function SizesByStore({ shoe, dicks, roomy = false }: { shoe: Shoe; dicks?: Dicks | null; roomy?: boolean }) {
  const { products, latest, date } = useApp();
  const d = dicks?.readings[shoe.code];
  const rows = products.stores.filter((s) => soldAt(s.id, shoe)).map((s) => ({ id: s.id, r: latest?.readings[`${shoe.code}|${s.id}`] }));
  const cells = (store: string, pattern: string, r?: Reading, when = date) => products.sizes.map((size, i) => (
    <SizeCell key={size} small={!roomy} state={pattern[i]} tip={{ title: `${shoe.name}, size ${size}`, color: STORE[store].dark, photo: shoe.image, store: STORE[store].name, value: SIZE_WORD[pattern[i]] ?? 'Unknown', date: longDate(when), meaning: sizeWords(r, store, size) ?? (pattern[i] === '-' ? 'The store does not offer this size.' : undefined) }} />));
  const line = 'grid items-center gap-1 [grid-template-columns:86px_repeat(9,minmax(0,1fr))] sm:[grid-template-columns:110px_repeat(9,minmax(0,1fr))]';
  return (
    <Marks label={`Sizes of ${shoe.name} by store`} className={roomy ? 'space-y-2.5' : 'space-y-1.5'}>
      <div className={line}><span className="text-label text-grey">US size</span>{products.sizes.map((s) => <span key={s} className="tnum text-center text-label text-grey">{s}</span>)}</div>
      {rows.map(({ id, r }) => (
        <div key={id} className={line}>
          <span className="flex items-center gap-1.5 text-label font-medium text-ink"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: STORE[id].color }} />{STORE[id].name}</span>
          {r?.sizes && (r.status === 'in_stock' || r.status === 'sold_out') ? cells(id, r.sizes, r) : <span className="col-span-9 rounded-md border border-dashed border-faint px-2 py-1 text-label text-grey">{STATUS[r?.status ?? 'error']}</span>}
        </div>
      ))}
      {d?.confirmed && d.sizes && <div className={`${line} border-t border-line pt-1.5`}><span className="flex items-center gap-1.5 text-label font-medium text-ink"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: STORE.dicks.color }} />Dick's</span>{cells('dicks', d.sizes, undefined, dicks!.date ?? date)}</div>}
    </Marks>
  );
}

/** Price of one shoe at every store, as bars, with links to the store pages. */
export function PricesByStore({ shoe, dicks }: { shoe: Shoe; dicks?: Dicks | null }) {
  const { products, latest, date } = useApp();
  const mark = useMark();
  const list = products.stores.filter((s) => soldAt(s.id, shoe));
  const max = Math.max(shoe.originalPrice, ...list.map((s) => latest?.readings[`${shoe.code}|${s.id}`]?.price ?? 0)) * 1.02;
  const d = dicks?.readings[shoe.code];
  return (
    <Marks label={`Price of ${shoe.name} by store`} className="space-y-2">
      {list.map((s) => {
        const r = latest?.readings[`${shoe.code}|${s.id}`]; const c = STORE[s.id];
        return (
          <div key={s.id} className="flex items-center gap-2">
            <a href={r?.url || s.origin} target="_blank" rel="noopener noreferrer" className="flex w-[104px] shrink-0 items-center gap-1 text-label font-medium text-ink hover:text-brand hover:underline sm:w-[124px]">{c.name}<ExternalLink size={12} className="shrink-0 text-grey" /></a>
            <div {...mark(priceTip(shoe, s.id, r, date, c.dark))} className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-1">
              <span className="relative h-4 min-w-0 flex-1 rounded-full bg-[#e6ebf3]">
                {r?.status === 'in_stock' && r.price != null && <span className="anim-bar-h block h-full rounded-full" style={{ width: `${(r.price / max) * 100}%`, background: c.color }} />}
                <span className="absolute -inset-y-1 w-[2px] rounded bg-ink" style={{ left: `${(shoe.originalPrice / max) * 100}%` }} />
              </span>
              <span className="w-[92px] shrink-0 text-right">{r?.status === 'in_stock' ? <><span className="tnum block text-text font-bold text-ink">{money(r.price)}</span><span className="block text-label text-grey">{offText(r.discount)}</span></> : <span className="text-label text-grey">{STATUS[r?.status ?? 'error']}</span>}</span>
            </div>
          </div>
        );
      })}
      <p className="flex items-center gap-1.5 text-label text-grey"><span className="inline-block h-3.5 w-[2px] rounded bg-ink" />Original price on our list: {money(shoe.originalPrice)}</p>
      <p className="border-t border-line pt-2 text-label text-grey"><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: STORE.dicks.color }} /><span className="font-medium text-ink">Dick's</span> (shown apart): {shoe.extra ? 'we do not look for this extra shoe there' : dicksWords(d)}</p>
    </Marks>
  );
}
export function dicksWords(d?: { confirmed: boolean; status: string; price?: number | null; backOrder?: string[]; priceInCart?: boolean; matchedBy?: string }) {
  if (!d || d.status === 'not_read') return 'not read today';
  if (!d.confirmed) return 'this shoe is not confirmed on their page';
  const how = d.matchedBy === 'style number' ? ', matched by style number' : '';
  if (d.status === 'in_stock') return `${money(d.price)}${d.priceInCart ? ', price shown only in the cart' : ''}${how}`;
  if (d.status === 'sold_out') return `${d.backOrder?.length ? `none of our 9 sizes in stock now, ${d.backOrder.length} on back-order` : 'sold out'}${how}`;
  return `stock not shown on their page${how}`;
}

/** Blue = codes allowed, dark = no codes, dashed = the store does not say. Neutral on purpose: a code is not good or bad news by itself. */
export const CODE_LOOK: Record<CodeStatus, { bg: string; ink: string; icon: typeof Ban }> = { yes: { bg: '#dfeafb', ink: '#134a90', icon: TicketPercent }, no: { bg: '#4a566b', ink: '#ffffff', icon: Ban }, unknown: { bg: '#ffffff', ink: '#5b667a', icon: HelpCircle } };
export const aboutPrice = (n: number) => `about $${Math.round(n)}`;
export function codeTip(shoe: Shoe, store: string, r: Reading | undefined, offer: StoreOffer | undefined, date: string): Tip {
  const status = codeStatus(r); const better = priceWithCode(r, offer); const tag = couponWords(r);
  return {
    title: shoe.name, color: STORE[store].dark, photo: shoe.image, store: `${STORE[store].name} · ${shoe.colour || shoe.code}`, date: longDate(date),
    value: status ? CODE_WORDS[status] : !soldAt(store, shoe) ? 'Not sold here' : STATUS[r?.status ?? 'error'] ?? 'Not read today',
    rows: status && r?.price != null ? [{ label: 'Shelf price today', value: money(r.price) }, ...(better ? [{ label: `With code ${better.code}`, value: aboutPrice(better.price) }] : [])] : undefined,
    meaning: better ? `Code may work: ${aboutPrice(better.price)}. We never take a code off the price.` : tag ? `The store tags this shoe with: ${tag}.` : status === 'no' ? 'The store leaves this shoe out of its codes.' : status === 'yes' ? "The store does not leave this shoe out. Today's offer may still not fit it." : status === 'unknown' ? 'The store does not say if codes work on this shoe.' : undefined,
  };
}
/** One cell of the coupon table: icon and word, and the price with the code when the store's own rules allow it. */
export function CodeCell({ shoe, store, r, offer }: { shoe: Shoe; store: string; r?: Reading; offer?: StoreOffer }) {
  const { date, openShoe } = useApp();
  const mark = useMark();
  const status = codeStatus(r), better = priceWithCode(r, offer);
  const look = status ? CODE_LOOK[status] : null; const Icon = look?.icon;
  return (
    <div {...mark(codeTip(shoe, store, r, offer, date), () => openShoe(shoe.code))} className={`flex h-[42px] w-full min-w-[116px] flex-col items-center justify-center rounded-lg px-1.5 transition hover:brightness-95 ${!status || status === 'unknown' ? 'border border-dashed border-faint' : ''}`} style={{ background: look?.bg ?? '#ffffff', color: look?.ink ?? '#5b667a' }}>
      {status && Icon ? <><span className="inline-flex items-center gap-1 text-label font-semibold"><Icon size={14} strokeWidth={2.4} />{better ? 'Code may work' : { yes: 'Allowed', no: 'No codes', unknown: 'Not shown' }[status]}</span>{better && <span className="tnum text-label">{aboutPrice(better.price)}</span>}</>
        : <span className="text-label">{!soldAt(store, shoe) ? 'Not sold here' : STATUS[r?.status ?? 'error']}</span>}
    </div>
  );
}
/** The same facts for one shoe, one line per store. */
export function CodesByStore({ shoe, coupons }: { shoe: Shoe; coupons?: Coupons | null }) {
  const { products, latest, date } = useApp();
  const mark = useMark();
  return (
    <Marks label={`Codes for ${shoe.name} by store`} className="space-y-1.5">
      {products.stores.filter((s) => soldAt(s.id, shoe)).map((s) => {
        const r = latest?.readings[`${shoe.code}|${s.id}`]; const offer = coupons?.offers[s.id];
        const status = codeStatus(r), better = priceWithCode(r, offer); const Icon = status ? CODE_LOOK[status].icon : Minus;
        return (
          <div key={s.id} {...mark(codeTip(shoe, s.id, r, offer, date))} className="flex items-center gap-2 rounded-md py-1">
            <span className="flex w-[118px] shrink-0 items-center gap-1.5 text-label font-medium text-ink"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: STORE[s.id].color }} />{STORE[s.id].name}</span>
            <span className="inline-flex min-w-0 items-center gap-1.5 text-text text-slate"><Icon size={15} className="shrink-0 text-grey" />{status ? CODE_WORDS[status] : STATUS[r?.status ?? 'error']}{better && <span className="font-semibold text-ink">Code may work: {aboutPrice(better.price)}</span>}</span>
          </div>
        );
      })}
    </Marks>
  );
}
