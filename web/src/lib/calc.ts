import { familyRows, groupFamilies, numberFor, storeShare, type Change, type Measure, type Scope } from '@shared/measure.mjs';
import type { Families, History, Latest, Products } from '../types';
import { GROUP, STORE } from './brand';
import { longDate, pct, plural, shortDate } from './format';

export interface CalcRow { label: string; detail?: string; value: string; source?: string; url?: string; kind?: 'part' | 'sub' | 'result' | 'out' }
export interface Calc { title: string; sub: string; how: string; rows: CalcRow[]; notes: string[] }

const one = (v: number | null) => (v === null ? '–' : `${(v * 100).toFixed(1)}%`);
export const MEASURE: Record<Measure, { name: string; short: string }> = {
  sale: { name: 'Colours on sale', short: 'on sale' },
  discount: { name: 'Average discount', short: 'average discount' },
  sizes: { name: 'Sizes in stock', short: 'sizes in stock' },
};
export const changeNote = (c: Change | null) => (c ? `Change, ${c.label}: from ${one(c.before)} (${shortDate(c.earlier[0])} to ${shortDate(c.earlier[1])}) to ${one(c.after)} (${shortDate(c.later[0])} to ${shortDate(c.later[1])}). Each store is compared only with itself. Under 2 points we say "steady".` : null);

/** Everything behind one number: stores used, counts, dates, links. Built from the same file that makes the number. */
export function calcFor({ measure, scope, products, families, history, latest, date, start, fullPrice = false }: { measure: Measure; scope: Exclude<Scope, { shoe: string }>; products: Products; families?: Families | null; history?: History | null; latest?: Latest | null; date: string; start: string; fullPrice?: boolean }): Calc {
  const input = { measure, products, families, history, date, start };
  const ids = 'group' in scope ? groupFamilies(products, scope.group) : [scope.family];
  const name = 'group' in scope ? GROUP[scope.group as keyof typeof GROUP].name : products.families.find((f) => f.id === scope.family)!.name;
  const rows: CalcRow[] = [];
  const notes: string[] = [];
  const all = familyRows(families).filter((r) => r.date === date);
  for (const id of ids) {
    const family = products.families.find((f) => f.id === id)!;
    if (measure === 'sizes') {
      for (const shoe of products.shoes.filter((s) => s.family === id)) for (const store of products.stores) {
        const r = latest?.readings[`${shoe.code}|${store.id}`];
        const h = history?.series[`${shoe.code}|${store.id}`]?.find((x) => x[0] === date);
        const who = `${shoe.name}, ${shoe.code}`;
        const link = { source: `${STORE[store.id].name}, ${shortDate(date)}`, url: r?.url };
        if (h && (h[1] === 'in_stock' || h[1] === 'sold_out') && h[4]) { const n = [...h[4]].filter((c) => c === '1').length; rows.push({ label: who, detail: `${n} of 9 sizes in stock`, value: one(n / 9), ...link }); }
        else if (h && h[1] !== 'not_listed') rows.push({ label: who, detail: 'We could not read it that day, so it is left out', value: 'left out', ...link, kind: 'out' });
      }
    } else {
      for (const store of products.stores) {
        const r = all.find((x) => x.family === id && x.store === store.id);
        if (!r && store.id === 'nike' && family.brand !== 'Nike' && family.brand !== 'Jordan') continue;
        const s = storeShare(r, measure);
        const link = { source: `${STORE[store.id].name}, ${shortDate(date)}`, url: families?.sources[`${id}|${store.id}`] };
        const part = r?.partial ? ' (the page shows only part of the range)' : '';
        if (s.value === null) rows.push({ label: family.name, detail: `Left out: ${s.reason}`, value: 'left out', ...link, kind: 'out' });
        else rows.push({ label: family.name, detail: measure === 'sale' ? `${r!.onDiscount} of ${r!.available} available colours on sale${part}` : `average over ${r!.available} available colours, those at full price count as 0${part}`, value: one(s.value), ...link });
      }
    }
    if (ids.length > 1) rows.push({ label: family.name, detail: measure === 'sizes' ? 'average of the lines above' : 'average of the stores above, each store counts the same', value: one(numberFor({ ...input, scope: { family: id } }).value), kind: 'sub' });
  }
  const n = numberFor({ ...input, scope });
  rows.push({ label: `${name}: ${MEASURE[measure].short}`, detail: ids.length > 1 ? `average of the ${ids.length} shoe families` : `average of ${plural(n.parts.length, measure === 'sizes' ? 'line' : 'store')}`, value: `${one(n.value)}, shown as ${pct(n.value)}`, kind: 'result' });
  if (fullPrice && n.value !== null) rows.push({ label: `${name}: full price`, detail: 'everything that is not on sale', value: pct(1 - n.value), kind: 'result' });
  if (measure !== 'sizes') notes.push('Only colours that can be bought are counted. A store with fewer than 3 available colours is left out.');
  if (measure === 'discount') notes.push('A discount is measured against our own list of original prices where we have one, else against the store\'s original price.');
  if (measure === 'sizes') notes.push('We follow 9 sizes: men\'s US 8 to 12 with half sizes. Stores that do not list a shoe are left out.');
  if ('group' in scope && scope.group === 'Established') notes.push('Air Jordan 1 Mid and High are shown on the pages, but do not count in the group.');
  if (date !== start) notes.push('A line over time uses only the stores that give a number every day, so its end can differ a little from this number.');
  notes.push("Dick's is not in this number, because we started reading it later.");
  const c = changeNote(n.change); if (c) notes.push(c);
  return { title: `${name}: ${MEASURE[measure].name.toLowerCase()}`, sub: `Read on ${longDate(date)} (US Eastern)`, how: HOW[measure], rows, notes };
}
const HOW: Record<Measure, string> = {
  sale: 'For each store: colours on sale divided by colours that can be bought. Then the average of the stores.',
  discount: 'For each store: the average % off over all colours that can be bought. Then the average of the stores.',
  sizes: 'For each shoe at each store: sizes in stock divided by 9. Then the average.',
};
