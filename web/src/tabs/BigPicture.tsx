import { useMemo } from 'react';
import { LayoutList, Scale } from 'lucide-react';
import { GROUPS, fullPriceChange, headline, numberFor, placeOn, trendWords, type Change } from '@shared/measure.mjs';
import type { Family, GroupId } from '../types';
import { useFiles } from '../lib/data';
import { GROUP, STORE } from '../lib/brand';
import { familyPhoto, useApp } from '../lib/app';
import { calcFor } from '../lib/calc';
import { isWomens, longDate, pct } from '../lib/format';
import { CalcButton } from '../components/CalcSheet';
import { ChangeArrow } from '../components/Change';
import { FamilyLabel } from '../components/Shoe';
import { CellBar, SplitBar } from '../components/charts/Bars';
import { Legend } from '../components/charts/ChartBase';
import { Marks, useMark } from '../components/charts/Hover';
import { Card, CardHeader, Loading } from '../components/ui/Card';
import { Photo } from '../components/ui/Photo';
import { Table, type Column } from '../components/ui/Table';

interface Row { f: Family; sale: number | null; change: Change | null; sizes: number | null; place: number | null | undefined; who?: string }

export default function BigPicture() {
  const app = useApp();
  const { products, latest, date, start, day, openShoe, openFamily, openCalc } = app;
  const { data, loading } = useFiles('families', 'history', 'rankings');
  const mark = useMark();
  const { families, history, rankings } = data;
  const n = useMemo(() => {
    const base = { products, families, history, date, start };
    return {
      groups: Object.fromEntries(GROUPS.map((g) => [g, numberFor({ ...base, measure: 'sale', scope: { group: g } })])),
      rows: products.families.map((f): Row => {
        const sale = numberFor({ ...base, measure: 'sale', scope: { family: f.id } });
        return { f, sale: sale.value, change: fullPriceChange(sale.change), sizes: f.familyLevelOnly ? null : numberFor({ ...base, measure: 'sizes', scope: { family: f.id } }).value, place: placeOn(rankings, 'nike', f.id, date), who: rankings?.stores.nike?.days.find((d) => d.date === date)?.positions[f.id]?.who };
      }),
    };
  }, [products, families, history, rankings, date, start]);
  if (loading) return <Loading />;
  const calc = (measure: 'sale' | 'sizes', scope: { group: string } | { family: string }, fullPrice = false) => openCalc(calcFor({ measure, scope, products, families, history, latest, date, start, fullPrice }));
  const head = headline(n.groups.Established.value, n.groups.Newer.value);
  const pair = [products.shoes.find((s) => s.family === 'af1'), products.shoes.find((s) => s.family === 'p6000')];

  const columns: Column<Row>[] = [
    { key: 'name', header: 'Shoe family', sort: (r) => r.f.name, render: (r) => <span className="flex items-center gap-3"><span className="h-9 w-1 shrink-0 rounded-full" style={{ background: GROUP[r.f.group].color }} /><FamilyLabel id={r.f.id} compact line={r.f.familyLevelOnly ? 'Not in the group' : undefined} /></span> },
    { key: 'full', header: 'Full price', width: '20%', sort: (r) => (r.sale === null ? null : 1 - r.sale), render: (r) => <CellBar value={r.sale === null ? null : 1 - r.sale} color={GROUP[r.f.group].color} text={r.sale === null ? '–' : pct(1 - r.sale)} open={() => calc('sale', { family: r.f.id }, true)} tip={{ title: r.f.name, color: GROUP[r.f.group].dark, photo: familyPhoto(products, r.f.id), store: 'Average of our main stores', value: r.sale === null ? 'Not enough data' : `${pct(1 - r.sale)} at full price`, date: longDate(date), meaning: r.sale === null ? 'Too few colours to count today.' : `${Math.round(r.sale * 100)} of every 100 colours are on sale. Click to see the counts.` }} /> },
    { key: 'sizes', header: 'Sizes in stock', width: '20%', sort: (r) => r.sizes, render: (r) => r.sizes === null ? <span className="text-label text-grey">Sizes not followed</span> : <CellBar value={r.sizes} color={GROUP[r.f.group].color} text={pct(r.sizes)} open={() => calc('sizes', { family: r.f.id })} tip={{ title: r.f.name, color: GROUP[r.f.group].dark, photo: familyPhoto(products, r.f.id), store: 'Average of our main stores', value: `${pct(r.sizes)} of sizes in stock`, date: longDate(date), meaning: `About ${(r.sizes * 9).toFixed(1).replace('.0', '')} of the 9 sizes we follow can be bought.` }} /> },
    { key: 'place', header: 'Best-seller page', width: 108, align: 'center', sort: (r) => r.place ?? null, render: (r) => { const nike = r.f.brand === 'Nike' || r.f.brand === 'Jordan'; return <span {...mark({ title: r.f.name, color: GROUP[r.f.group].dark, photo: familyPhoto(products, r.f.id), store: 'Nike.com best-seller page', value: r.place ? `Place ${r.place}` : r.place === null && nike ? 'Not on first page' : nike ? 'Not read today' : 'Not sold by Nike', date: longDate(date), meaning: r.place ? (isWomens(r.who) ? "The shoe shown there is a women's version." : 'A place on a page, not a count of sales.') : undefined })} className="inline-flex flex-col items-center">{r.place ? <><span className="tnum rounded-lg bg-[#e9e4fb] px-2.5 py-0.5 text-text font-bold text-[#3c2299]">{r.place}</span>{isWomens(r.who) && <span className="text-label text-grey">women's</span>}</> : <span className="text-label text-grey">{nike ? (r.place === null ? 'Not on first page' : 'Not read') : 'Not at Nike'}</span>}</span>; } },
    { key: 'change', header: 'Full price: change', width: 126, align: 'center', sort: (r) => r.change?.points ?? null, render: (r) => <ChangeArrow change={r.change} good="up" /> },
  ];
  const label = n.rows.find((r) => r.change)?.change?.label;

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1b5fb5] to-[#4b2bbf] px-5 py-6 text-white shadow-card sm:px-8 sm:py-7">
        <span className="absolute -right-10 -top-24 h-72 w-72 rounded-full bg-[#f47230]/25" /><span className="absolute -bottom-28 right-40 h-64 w-64 rounded-full bg-[#00b894]/25" />
        <div className="relative flex items-center justify-between gap-6">
          <div className="min-w-0 max-w-[760px]">
            <p className="text-title font-semibold text-white/90">Is Nike getting healthier?</p>
            <h2 className="mt-2 text-banner font-bold">
              {head.parts.map((p, i) => p.number ? <span key={i}><span className="text-gold">{p.text}</span>{head.parts[i + 1]?.text === '.' && '.'}<span className="ml-1.5 inline-block align-[3px]"><CalcButton light what={p.number === 'classics' ? 'Nike classics' : 'Nike newer'} onClick={() => calc('sale', { group: p.number === 'classics' ? 'Established' : 'Newer' })} /></span></span> : p.text === '.' ? null : <span key={i}>{p.text}</span>)}
            </h2>
            <p className="mt-3 text-text text-white/90">{trendWords(n.groups.Established.change, n.groups.Newer.change, day)}</p>
          </div>
          <div className="hidden shrink-0 gap-3 lg:flex">{pair.map((s) => s && <button key={s.code} type="button" onClick={() => openShoe(s.code)} aria-label={`Open ${s.name}`} className="rounded-2xl bg-white p-2 shadow-pop outline-white transition hover:-translate-y-0.5"><Photo src={s.image} name={s.name} size={112} className="!rounded-xl !bg-white" /><span className="block pt-1 text-center text-label font-semibold text-ink">{GROUP[s.group].short}</span></button>)}</div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card>
          <CardHeader icon={Scale} title="How much sells at full price?" line="Share of colours, average of our main stores" />
          <Marks label="Full price and on sale by group" className="flex flex-1 flex-col justify-between gap-5 md:flex-row md:gap-4 xl:flex-col xl:gap-5">
            {GROUPS.map((g: GroupId) => {
              const v = n.groups[g].value; const c = GROUP[g];
              const shoes = products.families.filter((f) => f.group === g && !f.familyLevelOnly);
              const tip = (full: boolean) => ({ title: c.name, color: c.dark, photo: familyPhoto(products, shoes[0].id), store: 'Average of our main stores', value: v === null ? 'Not enough data' : full ? `${pct(1 - v)} at full price` : `${pct(v)} on sale`, date: longDate(date), meaning: v === null ? undefined : full ? `${Math.round((1 - v) * 100)} of every 100 colours sell at full price.` : `${Math.round(v * 100)} of every 100 colours sell below the original price.` });
              return (
                <div key={g} className="flex flex-1 flex-col justify-center gap-2.5 rounded-2xl p-3" style={{ background: `${c.color}0f` }}>
                  <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-title font-bold"><span className="h-3 w-3 rounded-[4px]" style={{ background: c.color }} />{c.name}<CalcButton what={c.name} onClick={() => calc('sale', { group: g }, true)} /></span><ChangeArrow change={fullPriceChange(n.groups[g].change)} good="up" /></div>
                  <div className="flex gap-1.5">{shoes.slice(0, 5).map((f) => <button key={f.id} type="button" onClick={() => openFamily(f.id)} aria-label={`Open ${f.name}`} title={f.name}><Photo src={familyPhoto(products, f.id)} name={f.name} size={52} className="!bg-white transition hover:brightness-95" /></button>)}</div>
                  <div>
                    <div className="mb-1 flex justify-between text-text text-slate"><span><b className="tnum text-title text-ink">{v === null ? '–' : pct(1 - v)}</b> full price</span><span><b className="tnum text-title text-ink">{pct(v)}</b> on sale</span></div>
                    {v !== null && <SplitBar parts={[{ key: 'full', share: 1 - v, color: c.color, tip: tip(true), open: () => calc('sale', { group: g }, true) }, { key: 'sale', share: v, color: c.soft, tip: tip(false), open: () => calc('sale', { group: g }, true) }]} />}
                  </div>
                </div>
              );
            })}
          </Marks>
          <p className="mt-3 text-label text-slate">Strong colour: full price. Light colour: on sale.</p>
        </Card>
        <Card>
          <CardHeader icon={LayoutList} title="How is each shoe family doing?" line={label ? `Change: ${label}` : 'Click a shoe or a bar to see more'} right={<Legend items={GROUPS.map((g) => ({ label: GROUP[g].name, color: GROUP[g].color }))} />} />
          <Marks label="Shoe families" className="hidden sm:block"><Table label="Shoe families" columns={columns} rows={n.rows} getKey={(r) => r.f.id} minWidth={680} /></Marks>
          <Marks label="Shoe families" className="space-y-3 sm:hidden">
            {n.rows.map((r) => (
              <div key={r.f.id} className="rounded-xl bg-rowB p-3">
                <div className="flex items-start justify-between gap-2"><FamilyLabel id={r.f.id} line={r.f.familyLevelOnly ? 'Not counted in the group' : undefined} /><ChangeArrow change={r.change} good="up" /></div>
                {[columns[1], columns[2]].map((c) => <div key={c.key} className="mt-1.5 grid grid-cols-[92px_1fr] items-center gap-2"><span className="text-label text-grey">{c.header}</span>{c.render(r, 0)}</div>)}
                <div className="mt-1.5 grid grid-cols-[92px_1fr] items-center gap-2"><span className="text-label text-grey">{STORE.nike.name} page</span><span className="justify-self-start">{columns[3].render(r, 0)}</span></div>
              </div>
            ))}
          </Marks>
        </Card>
      </div>
    </div>
  );
}
