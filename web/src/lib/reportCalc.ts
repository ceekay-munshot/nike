import { ANSWERS, LEAST_GOOD_DAYS, PLACE_STEP, STEADY_POINTS, placeOver, weekNumber, weekRow, type Block, type Change, type Measure, type PlaceChange, type ReportFiles, type Scope } from '@shared/measure.mjs';
import { gapWords, oneDecimal, type MonthGroup, type ReportAt } from '@shared/report.mjs';
import type { GroupId, Latest } from '../types';
import { GROUP, STORE } from './brand';
import { MEASURE, changeNote, type Calc, type CalcRow } from './calc';
import { isWomens, longDate, pct, plural, shortDate } from './format';
import { blockName, span } from './report';

const one = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${(v * 100).toFixed(1)}%`);
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)} points`;
const title = (w: Block) => `${blockName(w)}, ${span(w.from, w.to)}`;
type Files = ReportFiles & { start: string };

/** One weekly number: every store (or shoe at a store) behind it, with the days used. */
export function calcWeek(measure: Measure, scope: Exclude<Scope, { shoe: string }>, files: Files, week: Block, latest: Latest | null): Calc {
  const n = weekNumber({ ...files, measure, scope }, week);
  const family = (id: string) => files.products.families.find((f) => f.id === id)!;
  const name = 'group' in scope ? GROUP[scope.group as GroupId].name : family(scope.family).name;
  const rows: CalcRow[] = [...n.used, ...n.leftOut].map((p) => {
    const shoe = p.shoe ? files.products.shoes.find((s) => s.code === p.shoe) : null;
    const few = p.days < LEAST_GOOD_DAYS;
    return { label: shoe ? `${shoe.name}, ${shoe.code}` : family(p.family).name, detail: few ? `${plural(p.days, 'good day')}, we need ${LEAST_GOOD_DAYS}` : `average of ${plural(p.days, 'day')}`, value: few ? 'left out' : one(p.value), source: STORE[p.store].name, url: p.shoe ? latest?.readings[`${p.shoe}|${p.store}`]?.url : files.families?.sources[`${p.family}|${p.store}`], kind: few ? 'out' : undefined };
  });
  rows.push({ label: `${name}: ${MEASURE[measure].short}`, detail: 'group' in scope ? 'average of its shoe families, each store counts the same' : measure === 'sizes' ? 'average of the lines above' : 'average of the stores, each store counts the same', value: n.value === null ? 'Not enough days' : `${one(n.value)}, shown as ${pct(n.value)}`, kind: 'result' });
  const notes = [`A week needs at least ${LEAST_GOOD_DAYS} good days at a store. Stores with fewer days are left out.`, "Dick's is never in this number."];
  const c = changeNote(n.change); if (c) notes.push(c);
  return { title: `${name}: ${MEASURE[measure].name.toLowerCase()}`, sub: title(week), how: measure === 'sizes' ? 'For each shoe at each store: sizes in stock out of 9, averaged over the week. Then the average of all lines.' : `For each store: the daily ${measure === 'sale' ? 'share of colours on sale' : 'average discount'}, averaged over the week. Then the average of the stores.`, rows, notes };
}

export function calcBack(family: string, files: Files, week: Block): Calc {
  const f = files.products.families.find((x) => x.id === family)!; const r = weekRow(files, family, week).back;
  const list = (files.events?.events ?? []).filter((e) => e.type === 'restock' && e.family === family && e.date >= week.from && e.date <= week.last);
  const rows: CalcRow[] = list.map((e) => ({ label: `${e.name}, ${e.code}`, detail: `${shortDate(e.date)}: size ${e.sizes?.join(', ')}`, value: String(e.sizes?.length ?? 0), source: STORE[e.store]?.name, url: e.url }));
  rows.push({ label: `${f.name}: sizes that came back`, detail: 'all lines added up', value: r?.value === null || !r ? 'Not enough days' : String(r.value), kind: 'result' });
  const notes = ['A size came back when it was sold out on one good reading and in stock on a later good reading. It says nothing about how many pairs there are.'];
  if (r?.change) notes.push(`Against the week before, only shoes at stores read well in both weeks: from ${r.change.before} to ${r.change.after}. Under 2 sizes we say "steady".`);
  return { title: `${f.name}: sizes that came back`, sub: title(week), how: 'We add up the sizes that were sold out and came back in stock in this week, at our main stores.', rows, notes };
}

const placeWords = (n: number | null) => (n === null ? 'not on the first page' : `place ${oneDecimal(n)}`);
export const placeNote = (c: PlaceChange) => `Change, ${c.label}: from ${placeWords(c.before)} (${span(...c.earlier)}) to ${placeWords(c.after)} (${span(...c.later)}). ${PLACE_STEP} places or more = moved. Days with a women's listing are left out of a change.`;
export function calcPlace(family: string, files: Files, week: Block): Calc {
  const f = files.products.families.find((x) => x.id === family)!; const r = weekRow(files, family, week).place;
  const url = files.rankings?.stores.nike?.url ?? undefined;
  const rows: CalcRow[] = (files.rankings?.stores.nike?.days ?? []).filter((d) => d.date >= week.from && d.date <= week.last).map((d) => {
    const p = d.status === 'ok' ? d.positions[family] : undefined;
    return { label: longDate(d.date), detail: !p ? 'The page was not read that day' : p.position === null ? 'Not on the first page' : `${p.title ?? ''}${isWomens(p.who) ? " (women's version)" : ''}`, value: p?.position ? String(p.position) : '–', source: 'Nike.com best-seller page', url, kind: p ? undefined : 'out' };
  });
  rows.push({ label: `${f.name}: average place`, detail: r?.place != null ? `average of the ${plural(r.daysOn, 'day')} it was on the page` : undefined, value: !r || r.onPage === null ? 'Not enough days' : r.place === null ? 'Not on first page' : oneDecimal(r.place), kind: 'result' });
  const notes = ['This is a place on a web page, not a count of sales.', 'A family is "on the page" when it was there on more than half of the days we read the page.'];
  if (r?.change) notes.push(placeNote(r.change));
  return { title: `${f.name}: place on the best-seller page`, sub: title(week), how: 'The place where the family first appears on the Nike.com best-seller page, averaged over the week.', rows, notes };
}

const between = (c: Change | null) => (c ? `${one(c.before)} (${span(...c.earlier)}) to ${one(c.after)} (${span(...c.later)})` : 'Not enough good days');
const TONE = { good: 'good', bad: 'bad', steady: 'steady' } as const;
/** The three signs of one group and the rule that makes the answer. */
export function calcSigns(group: MonthGroup, at: ReportAt, files: Files): Calc {
  const { signs, answer } = at.groups[group]; const g = GROUP[group]; const said = (t: keyof typeof TONE | null) => (t ? TONE[t] : 'cannot be read');
  const rows: CalcRow[] = [
    { label: `${g.name}: colours on sale`, detail: between(signs.sale.change), value: signs.sale.points === null ? '–' : signed(signs.sale.points) },
    { label: 'Sign 1, on sale', detail: `${STEADY_POINTS} points fewer or more counts`, value: said(signs.sale.tone), kind: 'sub' },
    { label: 'Rivals: colours on sale', detail: between(signs.rivals.rivals), value: signs.rivals.rivals ? signed(signs.rivals.rivals.points) : '–' },
    { label: 'Sign 2, against rivals', detail: signs.rivals.points === null ? undefined : `change of ${g.name} minus change of rivals: ${signed(signs.rivals.points)}, ${gapWords(signs.rivals.points, signs.rivals.tone ?? '')}`, value: said(signs.rivals.tone), kind: 'sub' },
    ...signs.page.moves.map((m): CalcRow => ({ label: `${files.products.families.find((f) => f.id === m.family)!.name}: best-seller page`, detail: m.change ? `${placeWords(m.change.before)} to ${placeWords(m.change.after)}` : m.womens ? "the place comes from a women's listing, so it is not counted" : 'Not enough good days', value: !m.change ? 'not counted' : m.change.direction === 'steady' ? 'no move' : `moved ${m.change.direction}`, kind: m.change ? undefined : 'out' })),
    { label: 'Sign 3, best-seller page', detail: 'more families up than down = good, more down than up = bad', value: said(signs.page.tone), kind: 'sub' },
    { label: 'Sizes in stock', detail: `${between(signs.sizes.change)}. Shown, not a sign`, value: signs.sizes.change ? signed(signs.sizes.change.points) : '–', kind: 'out' },
    { label: `${g.name}: the answer`, value: ANSWERS[answer], kind: 'result' },
  ];
  return { title: `${g.name}: ${ANSWERS[answer]}`, sub: signs.label ? `Compared: ${signs.label}, up to ${longDate(at.date)}` : `Read on ${longDate(at.date)}`, how: 'Three signs. 2 good and none bad = getting better. 2 bad and none good = getting worse. Good and bad together = mixed. All other cases = steady.', rows, notes: ['The answer always comes from this rule, never from AI.', 'Before day 14 there is no answer. Before day 6 there are no signs.', 'Against rivals matters because January sales end for everyone.', 'Fewer sizes in stock can mean people are buying, or that less was delivered. So it is not a sign.', "Each store is compared only with itself. Dick's is not in it."] };
}

/** The facts behind the written points. */
export function calcPoints(facts: { words: { name: string; value: string | null; move: string | null; when: string | null }; tone: string; weekly: boolean }[], week: Block, used: string[], all: { id: string }[]): Calc {
  return {
    title: 'What changed?', sub: title(week), how: 'Our code makes a list of facts. The points use 3 or 4 of them. Our code fills in every name, number and movement word, and sets the colour.',
    rows: facts.map((f, i) => ({ label: f.words.name, detail: `${[f.words.move, f.words.when].filter(Boolean).join(' ') || 'no comparison yet'}${used.includes(all[i].id) ? '. Used in a point' : ''}`, value: f.words.value ?? '–', source: f.weekly ? 'average of the week' : 'that day' })),
    notes: ['Green = good for Nike, red = bad, grey = steady, blue = a number without a comparison.', `A change under ${STEADY_POINTS} points, or under ${PLACE_STEP} places, is "steady".`, 'We track prices and sizes, not sales.'],
  };
}
export { placeOver };
