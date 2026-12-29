import { ExternalLink, LineChart, Ruler, Search, Tag } from 'lucide-react';
import { useFiles } from '../lib/data';
import { GROUP, STORE } from '../lib/brand';
import { allShoes, growing, shoeOf, useApp } from '../lib/app';
import { longDate, money, offText } from '../lib/format';
import { useChoice } from '../lib/state';
import { ShoeFacts } from '../components/Panels';
import { CodesByStore, PricesByStore, SizesByStore } from '../components/Shoe';
import { Legend } from '../components/charts/ChartBase';
import { Lines } from '../components/charts/Lines';
import { Card, CardHeader, Loading } from '../components/ui/Card';
import { Dropdown, FilterRow } from '../components/ui/Controls';
import { Photo } from '../components/ui/Photo';

export default function ShoeFinder({ route }: { route: string[] }) {
  const { products, latest, days, day, go } = useApp();
  const { data, loading } = useFiles('history', 'dicks', 'coupons');
  const codes = allShoes(products).map((s) => s.code);
  const [last, setLast] = useChoice('finder-shoe', codes);
  const shoe = shoeOf(products, codes.includes(route[0]) ? route[0] : last)!;
  const pick = (code: string) => { setLast(code); go(['shoe-finder', code]); };
  const g = GROUP[shoe.group];
  const stores = products.stores.filter((s) => { const r = latest?.readings[`${shoe.code}|${s.id}`]; return r?.status !== 'not_listed' || data.history?.series[`${shoe.code}|${s.id}`]?.some((h) => h[2] !== null); });
  const rowAt = (store: string, d: string) => data.history?.series[`${shoe.code}|${store}`]?.find((h) => h[0] === d);
  const series = stores.map((s) => ({ id: s.id, label: STORE[s.id].name, color: STORE[s.id].color, dark: STORE[s.id].dark, values: days.map((d) => rowAt(s.id, d)?.[2] ?? null), tip: (i: number) => { const h = rowAt(s.id, days[i]); return { title: shoe.name, color: STORE[s.id].dark, photo: shoe.image, store: STORE[s.id].name, value: `${money(h?.[2])} · ${offText(h?.[3])}`, date: longDate(days[i]), meaning: `Original price on our list: ${money(shoe.originalPrice)}.` }; } }));
  const known = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  // Prices do not start at $0 here, so small moves stay visible.
  const low = Math.min(shoe.originalPrice, ...known), high = Math.max(shoe.originalPrice, ...known);
  const step = high - low > 60 ? 40 : high - low > 25 ? 20 : 10;
  const from = Math.max(0, Math.floor((low - step / 2) / step) * step);
  const ticks = Array.from({ length: Math.ceil((high + step / 2 - from) / step) + 1 }, (_, i) => from + i * step);
  return (
    <>
      <FilterRow><Dropdown label="Find a shoe" width={340} searchable value={shoe.code} onChange={pick} options={(['Established', 'Newer', 'Rivals'] as const).flatMap((gr) => products.shoes.filter((s) => s.group === gr).map((s) => ({ value: s.code, label: s.name, hint: `${s.colour || ''} ${s.code}`.trim(), photo: s.image, group: GROUP[gr].name, find: `${s.brand} ${s.family}` }))).concat((products.extra ?? []).map((s) => ({ value: s.code, label: s.name, hint: `${s.colour || ''} ${s.code}`.trim(), photo: s.image, group: 'Extra shoes, in no average', find: `${s.brand} ${s.family}` })))} /></FilterRow>
      {loading ? <Loading /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader icon={Search} accent={g.dark} title={shoe.name} line={shoe.colour || shoe.code} />
            <div className="flex flex-1 flex-col items-center gap-5 sm:flex-row">
              <Photo src={shoe.image} name={shoe.name} size={210} className="!rounded-2xl" />
              <div className="w-full min-w-0 flex-1"><ShoeFacts shoe={shoe} />{shoe.note && <p className="mt-3 text-label text-grey">{shoe.note}</p>}</div>
            </div>
            <div className="mt-4 border-t border-line pt-3"><h4 className="mb-1 text-text font-semibold text-ink">Can you use a code?</h4><CodesByStore shoe={shoe} coupons={data.coupons} /></div>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3"><span className="text-label text-grey">Open the store page:</span>{stores.map((s) => <a key={s.id} href={latest?.readings[`${shoe.code}|${s.id}`]?.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-black/10 px-3 py-1 text-label font-medium transition hover:border-brand/40 hover:text-brand"><span className="h-2 w-2 rounded-sm" style={{ background: STORE[s.id].color }} />{STORE[s.id].name}<ExternalLink size={12} /></a>)}</div>
          </Card>
          <Card><CardHeader icon={Tag} title="What does it cost today?" line="Price at each store" /><PricesByStore shoe={shoe} dicks={data.dicks} /></Card>
          <Card><CardHeader icon={Ruler} title="Which sizes are in stock?" line="✓ in stock, ✕ sold out, – not offered" /><SizesByStore shoe={shoe} dicks={data.dicks} roomy /></Card>
          <Card>
            <CardHeader icon={LineChart} title="Is the price moving?" line="Price each day. Gap: sold out or not read" />
            <Legend className="mb-2" items={series.map((s) => ({ label: s.label, color: s.color }))} />
            <Lines label={`Price of ${shoe.name} over time`} days={days} height={230} min={from} max={ticks[ticks.length - 1]} ticks={ticks} format={(n) => money(n)} growing={growing(day)} series={series} />
          </Card>
        </div>
      )}
    </>
  );
}
