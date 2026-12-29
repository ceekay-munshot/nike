import { useMemo } from 'react';
import { BarChart3, LineChart } from 'lucide-react';
import { GROUPS, buildItems, lineOf, numberFor, type Measure } from '@shared/measure.mjs';
import { useFiles } from '../lib/data';
import { GROUP } from '../lib/brand';
import { familyPhoto, growing, useApp } from '../lib/app';
import { MEASURE, calcFor } from '../lib/calc';
import { longDate, pct } from '../lib/format';
import { niceTicks } from '../lib/chartMath';
import { useChoice } from '../lib/state';
import { CalcButton } from '../components/CalcSheet';
import { ChangeArrow } from '../components/Change';
import { groupLegend } from '../components/Filters';
import { Legend } from '../components/charts/ChartBase';
import { Columns } from '../components/charts/Columns';
import { Lines } from '../components/charts/Lines';
import { Card, CardHeader, Loading } from '../components/ui/Card';
import { FilterRow, Segmented } from '../components/ui/Controls';
import { ScrollBox } from '../components/ui/ScrollBox';

const QUESTION: Record<Measure, string> = { sale: 'Who has more colours on sale?', discount: 'Who gives bigger discounts?', sizes: 'Who has more sizes in stock?' };
const LINE: Record<Measure, string> = { sale: 'Share of colours on sale today', discount: 'Average discount over all colours today', sizes: 'Share of our 9 sizes in stock today' };
const MEANS: Record<Measure, (v: number) => string> = {
  sale: (v) => `${Math.round(v * 100)} of every 100 colours are on sale.`,
  discount: (v) => `Over all colours, the price is ${Math.round(v * 100)}% below the original on average.`,
  sizes: (v) => `About ${(v * 9).toFixed(1).replace('.0', '')} of the 9 sizes we follow can be bought.`,
};

export default function Rivals() {
  const { products, latest, date, start, days, day, openCalc, openFamily } = useApp();
  const { data, loading } = useFiles('families', 'history');
  const [measure, setMeasure] = useChoice<Measure>('rival-measure', ['sale', 'discount', 'sizes']);
  const [level, setLevel] = useChoice('rival-level', ['groups', 'families'] as const);
  const base = useMemo(() => ({ measure, products, families: data.families, history: data.history }), [measure, products, data.families, data.history]);
  const groups = useMemo(() => GROUPS.map((g) => ({ g, ...numberFor({ ...base, scope: { group: g }, date, start }), line: lineOf(buildItems({ ...base, scope: { group: g } }), days) })), [base, date, start, days]);
  const families = useMemo(() => products.families.filter((f) => measure !== 'sizes' || !f.familyLevelOnly).map((f) => ({ f, value: numberFor({ ...base, scope: { family: f.id }, date, start }).value })), [base, products, measure, date, start]);
  if (loading) return <Loading />;
  const calc = (scope: { group: string } | { family: string }) => openCalc(calcFor({ measure, scope, products, families: data.families, history: data.history, latest, date, start }));
  const tip = (name: string, g: keyof typeof GROUP, photo: string | null, v: number | null, when: string) => ({ title: name, color: GROUP[g].dark, photo, store: 'Average of our main stores', value: v === null ? 'No number' : `${pct(v)} ${MEASURE[measure].short}`, date: longDate(when), meaning: v === null ? 'Too few colours or stores to count.' : MEANS[measure](v) });
  const lead = (g: string) => familyPhoto(products, products.families.find((f) => f.group === g)!.id);
  const top = Math.max(0.05, ...groups.flatMap((x) => x.line.points.map((p) => p.value ?? 0)));
  const ticks = measure === 'sizes' ? [0, 0.25, 0.5, 0.75, 1] : niceTicks(top, 4);
  const better = measure === 'sizes' ? undefined : 'down';
  return (
    <>
      <FilterRow>
        <Segmented label="Measure" value={measure} onChange={setMeasure} options={[{ value: 'sale', label: 'On sale' }, { value: 'discount', label: 'Average discount' }, { value: 'sizes', label: 'Sizes in stock' }]} />
        <Segmented label="Compare" value={level} onChange={setLevel} options={[{ value: 'groups', label: '3 groups' }, { value: 'families', label: 'Each family' }]} />
      </FilterRow>
      <div className={`grid gap-4 ${level === 'groups' ? 'lg:grid-cols-2' : ''}`}>
        <Card>
          <CardHeader icon={BarChart3} title={QUESTION[measure]} line={LINE[measure]} />
          <Legend className="mb-2" items={groupLegend()} />
          {level === 'groups' ? <>
            <Columns label={LINE[measure]} height={330} max={measure === 'sizes' ? 1 : undefined} format={(n) => pct(n)} groups={groups.map((x) => ({ label: [GROUP[x.g].name], bars: [{ id: x.g, value: x.value, color: GROUP[x.g].color, text: pct(x.value), tip: tip(GROUP[x.g].name, x.g, lead(x.g), x.value, date), open: () => calc({ group: x.g }) }] }))} />
            <div className="mt-3 grid grid-cols-3 gap-2 pl-[44px]">{groups.map((x) => <div key={x.g} className="flex flex-wrap items-center justify-center gap-1.5"><ChangeArrow change={x.change} good={better} /><CalcButton what={GROUP[x.g].name} onClick={() => calc({ group: x.g })} /></div>)}</div>
          </> : <ScrollBox><div className="min-w-[880px] xl:min-w-0"><Columns label={LINE[measure]} height={340} max={measure === 'sizes' ? 1 : undefined} format={(n) => pct(n)} groups={families.map(({ f, value }) => ({ label: split(f.name), bars: [{ id: f.id, value, color: GROUP[f.group].color, text: pct(value), tip: tip(f.name, f.group, familyPhoto(products, f.id), value, date), open: () => openFamily(f.id) }] }))} /></div>{measure !== 'sizes' && <p className="mt-2 text-label text-grey">Air Jordan 1 Mid and High are shown, but do not count in the group.</p>}</ScrollBox>}
        </Card>
        <Card>
          <CardHeader icon={LineChart} title="Is the gap getting smaller?" line={`${MEASURE[measure].name}, each day, same stores every day`} />
          <Legend className="mb-2" items={groupLegend()} />
          <Lines label={`${MEASURE[measure].name} over time`} days={days} height={level === 'groups' ? 374 : 280} min={0} max={ticks[ticks.length - 1]} ticks={ticks} format={(n) => pct(n)} names growing={growing(day)} series={groups.map((x) => ({ id: x.g, label: GROUP[x.g].name, color: GROUP[x.g].color, dark: GROUP[x.g].dark, values: x.line.points.map((p) => p.value), tip: (i) => tip(GROUP[x.g].name, x.g, lead(x.g), x.line.points[i].value, days[i]), open: () => calc({ group: x.g }) }))} />
        </Card>
      </div>
    </>
  );
}
/** Two short lines instead of a cut or tilted name. */
function split(name: string): string[] {
  const m = name.match(/^(New Balance|Air Jordan 1|adidas) (.+)$/);
  return m ? [m[1], m[2]] : [name];
}
