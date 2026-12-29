// Every calculation behind the dashboard, in one plain file. No page code, no visits, no guesses.
// The dashboard uses it today, and the summaries will use the same file, so they can never disagree.
//
// How a number is built:
//   1. One small value per store and family (share of colours on sale) or per store and shoe (share of our 9 sizes in stock).
//   2. Plain averages on top. On sale: every store counts the same. Sizes: every shoe at a store counts the same.
//      A group is the simple average of its families.
// null always means "we do not know" and is shown as a gap, never as 0.

export const MAIN_STORES = ['nike', 'footlocker', 'champs', 'shoepalace', 'dtlr'];
export const GROUPS = ['Established', 'Newer', 'Rivals'];
export const LEAST_COLOURS = 3; // a store with fewer available colours is left out: 1 of 2 on sale is not "50%"
export const STEADY_POINTS = 2; // under 2 points = steady / about the same
export const FIRST_ARROW_DAY = 6;
export const WEEKLY_ARROW_DAY = 14;

const DAY = 86400000;
const stamp = (date) => Date.parse(`${date}T12:00:00Z`);
export const daysBetween = (from, to) => Math.round((stamp(to) - stamp(from)) / DAY);
export const dayNumber = (start, date) => daysBetween(start, date) + 1;
export const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const isShelf = (status) => status === 'in_stock' || status === 'sold_out';

/** families.json rows as objects. */
export const familyRows = (families) => (families?.rows || []).map((r) => Object.fromEntries(families.columns.map((c, i) => [c, r[i]])));

/** Families that count in a group: those with fixed shoes. Air Jordan 1 Mid and High are shown, but do not count. */
export const groupFamilies = (products, group) => products.families.filter((f) => f.group === group && !f.familyLevelOnly).map((f) => f.id);

/** One store, one family, one day: { value } or { reason } when it is left out. */
export function storeShare(row, measure = 'sale') {
  if (!row || row.status !== 'ok') return { value: null, reason: 'not read well that day' };
  if (row.available < LEAST_COLOURS) return { value: null, reason: row.available ? `only ${row.available} colour${row.available === 1 ? '' : 's'} available, we need ${LEAST_COLOURS}` : 'no colours available' };
  return { value: measure === 'discount' ? row.averageDiscountAllColours : row.onDiscount / row.available };
}

/** One shoe at one store on one day: sizes in stock out of 9. "Not listed" and failed readings are left out. */
export function sizeShare(pattern, status) {
  if (!isShelf(status) || !pattern) return null;
  return [...pattern].filter((c) => c === '1').length / pattern.length;
}

/**
 * The small values behind one number. Each has a path (its place in the averages: family, then store or shoe-at-a-store),
 * a value per day, and the days it was read well (a well-read day can still have no value, for example with too few colours).
 *   measure: 'sale' (share of colours on sale), 'discount' (average % off over all available colours), 'sizes'
 *   scope:   { group: 'Newer' } or { family: 'af1' } or { shoe: 'CW2288-111' } (sizes only)
 */
export function buildItems({ measure, scope, products, families, history, stores = MAIN_STORES }) {
  const wanted = scope.shoe ? null : scope.family ? [scope.family] : groupFamilies(products, scope.group);
  const items = new Map();
  const put = (family, store, shoe, date, value, good) => {
    const path = [family, shoe ? `${shoe}|${store}` : store];
    const key = path.join('|');
    if (!items.has(key)) items.set(key, { key, path, family, store, shoe, values: new Map(), read: new Set() });
    if (good) items.get(key).read.add(date);
    if (value !== null && value !== undefined) items.get(key).values.set(date, value);
  };
  if (measure === 'sizes') {
    for (const shoe of products.shoes) {
      if (scope.shoe ? shoe.code !== scope.shoe : !wanted.includes(shoe.family)) continue;
      for (const store of stores) for (const [date, status, , , pattern] of history?.series?.[`${shoe.code}|${store}`] || []) put(shoe.family, store, shoe.code, date, sizeShare(pattern, status), isShelf(status) || status === 'not_listed');
    }
  } else {
    for (const row of familyRows(families)) if (wanted?.includes(row.family) && stores.includes(row.store)) put(row.family, row.store, null, row.date, storeShare(row, measure).value, row.status === 'ok');
  }
  return [...items.values()];
}

/** Average of averages: first inside each family, then over the families. */
export function nestedMean(items, valueOf) {
  const known = items.map((i) => ({ path: i.path, value: valueOf(i) })).filter((i) => i.value !== null && i.value !== undefined);
  const level = (list, depth) => {
    if (!list.length) return null;
    if (depth >= list[0].path.length) return mean(list.map((i) => i.value));
    const parts = new Map();
    for (const i of list) { const k = i.path[depth]; if (!parts.has(k)) parts.set(k, []); parts.get(k).push(i); }
    return mean([...parts.values()].map((p) => level(p, depth + 1)));
  };
  return level(known, 0);
}

export const valueOn = (items, date) => nestedMean(items, (i) => i.values.get(date) ?? null);

/**
 * One value per day for a line. Every day uses the same stores (or the same shoes at the same stores), so a store that
 * fails or comes and goes cannot bend the line. A day on which one of them failed is a gap.
 * Which ones: those with a value on every day they were read well. If that is less than half of them, 8 of 10 days is enough.
 */
export function lineOf(items, dates) {
  const known = items.map((item) => ({ item, share: dates.filter((d) => item.values.has(d)).length / Math.max(1, dates.filter((d) => item.read.has(d)).length) })).filter((k) => k.share > 0);
  let pick = known.filter((k) => k.share === 1);
  if (pick.length * 2 < known.length) pick = known.filter((k) => k.share >= 0.8);
  if (!pick.length) { const most = Math.max(0, ...known.map((k) => k.share)); pick = known.filter((k) => k.share === most); }
  const used = pick.map((k) => k.item);
  return {
    points: dates.map((date) => ({ date, value: used.length && used.every((i) => i.values.has(date)) ? valueOn(used, date) : null })),
    used: used.map((i) => i.key),
  };
}

const shift = (date, days) => new Date(stamp(date) + days * DAY).toISOString().slice(0, 10);
const inside = (date, [from, to]) => date >= from && date <= to;

/**
 * Has it moved? Hidden before day 6. Days 6-13: last 3 days minus first 3 days. From day 14: last 7 days minus the 7 before.
 * Each store is compared only with itself, and needs good readings on most days of both periods. No arrow rather than a guess.
 */
export function changeOf(items, start, today) {
  const n = dayNumber(start, today);
  if (n < FIRST_ARROW_DAY) return null;
  const weekly = n >= WEEKLY_ARROW_DAY;
  const length = weekly ? 7 : 3;
  const later = [shift(today, 1 - length), today];
  const earlier = weekly ? [shift(today, 1 - 2 * length), shift(today, -length)] : [start, shift(start, length - 1)];
  const need = weekly ? 4 : 2;
  const average = (item, span) => { const v = [...item.values].filter(([d]) => inside(d, span)).map(([, x]) => x); return v.length >= need ? mean(v) : null; };
  const both = items.map((i) => ({ ...i, before: average(i, earlier), after: average(i, later) })).filter((i) => i.before !== null && i.after !== null);
  if (!both.length) return null;
  const change = nestedMean(both, (i) => i.after - i.before);
  return {
    change, points: change * 100,
    direction: Math.abs(change * 100) < STEADY_POINTS ? 'steady' : change > 0 ? 'up' : 'down',
    label: weekly ? 'last 7 days against the 7 days before' : 'since we started',
    before: nestedMean(both, (i) => i.before), after: nestedMean(both, (i) => i.after),
    earlier, later, used: both.map((i) => i.key),
  };
}

/** Everything a card needs about one number: today's value, the parts behind it, and the change. */
export function numberFor(input) {
  const items = buildItems(input);
  return { value: valueOn(items, input.date), items, change: changeOf(items, input.start, input.date), parts: items.filter((i) => i.values.has(input.date)).map((i) => ({ family: i.family, store: i.store, shoe: i.shoe, value: i.values.get(input.date) })) };
}

/** Place on the best-seller page. null = not on first page. undefined = the page was not read that day. */
export function placeOn(rankings, store, family, date) {
  const day = rankings?.stores?.[store]?.days?.find((d) => d.date === date);
  if (!day || day.status !== 'ok' || !(family in day.positions)) return undefined;
  return day.positions[family].position;
}

/** The colour step of a discount. Uses whole per cents, as shown on screen. */
export const BANDS = [
  { id: 'full', label: 'Full price', from: -Infinity },
  { id: 'd10', label: '1-10% off', from: 1 },
  { id: 'd20', label: '11-20% off', from: 11 },
  { id: 'd30', label: '21-30% off', from: 21 },
  { id: 'd40', label: '31-40% off', from: 31 },
  { id: 'd50', label: 'Over 40% off', from: 41 },
];
export const bandOf = (discount) => (discount === null || discount === undefined ? null : [...BANDS].reverse().find((b) => Math.round(discount * 100) >= b.from));

/** Few sizes left is not good or bad by itself. The price beside it tells which one it is. */
export function shelfWords({ status, sizes, discount }) {
  if (status === 'sold_out') return 'None of our 9 sizes can be bought.';
  if (status !== 'in_stock') return '';
  const inStock = [...(sizes || '')].filter((c) => c === '1').length;
  const sale = Math.round((discount || 0) * 100) >= 1;
  if (inStock > 4) return sale ? 'On sale, with most sizes still there.' : 'Full price, with most sizes still there.';
  return sale ? 'Few sizes left and on sale: clearing on sale.' : 'Few sizes left at full price: selling out at full price.';
}

/** The banner sentence. Fixed rules, no AI. */
export function headline(classics, newer) {
  const n = (v) => Math.round(v * 100);
  if (classics === null || newer === null) return { parts: [{ text: 'We could not read enough stores today to compare classics and newer shoes.' }] };
  const same = Math.abs(classics - newer) * 100 < STEADY_POINTS;
  return {
    parts: [
      { number: 'classics', text: `${n(classics)} of every 100` }, { text: ' Nike classic colours are on sale. For newer shoes it is ' },
      ...(same ? [{ text: 'about the same (' }, { number: 'newer', text: `${n(newer)}` }, { text: ').' }] : [{ number: 'newer', text: `${n(newer)}` }, { text: '.' }]),
    ],
    same,
  };
}
/** The second line of the banner: is it getting better? Less on sale = better. */
export function trendWords(classics, newer, day) {
  if (day < FIRST_ARROW_DAY) return `Day ${day} of our daily check. From day ${FIRST_ARROW_DAY} this line will say if it is getting better or worse.`;
  const one = (name, c) => (!c ? `${name}: not enough good days to compare` : c.direction === 'steady' ? `${name} steady` : `${name} ${Math.abs(Math.round(c.points))} points ${c.points < 0 ? 'fewer' : 'more'} on sale`);
  const label = classics?.label || newer?.label;
  return `${one('Classics', classics)}, ${one('newer shoes', newer)}${label ? ` (${label})` : ''}.`;
}

// --- smaller helpers used by single cards -------------------------------------------------------

/** Every calendar day from the first to the last, so a missed day shows as a gap. */
export function allDays(start, date) {
  const n = daysBetween(start, date);
  return Array.from({ length: Math.max(0, n) + 1 }, (_, i) => shift(start, i));
}
/** On average, how many physical shops hold one of our 9 sizes. Shops are never added up: one shop can hold many sizes. */
export function shopsPerSize(reading, sizes) {
  if (!reading || !isShelf(reading.status) || !reading.shopsHolding) return null;
  return mean(sizes.map((s) => reading.shopsHolding[s] ?? 0));
}
/** Sizes that sold out and sizes that came back, per day. */
export function sizeEventsPerDay(events, days) {
  const sum = (day, type) => events.filter((e) => e.date === day && e.type === type).reduce((n, e) => n + (e.sizes?.length || 0), 0);
  return days.map((day) => ({ day, soldOut: sum(day, 'sold_out'), back: sum(day, 'restock') }));
}
/** Colours seen for the first time after day one, newest first. */
export const newColours = (styles) => (styles?.rows || []).map((r) => Object.fromEntries(styles.columns.map((c, i) => [c, r[i]]))).filter((s) => !s.atStart).sort((a, b) => (a.firstSeen < b.firstSeen ? 1 : a.firstSeen > b.firstSeen ? -1 : 0));
/** Dick's, shown apart: share on sale among the colours whose page shows an original price. */
export function dicksShare(row) {
  if (!row || row.status !== 'ok') return { value: null, reason: 'not read today' };
  const known = row.available - (row.saleUnknown || 0);
  if (known < LEAST_COLOURS) return { value: null, known, reason: row.available ? `only ${known} colour${known === 1 ? '' : 's'} to count, we need ${LEAST_COLOURS}` : 'no colours available' };
  return { value: row.onSale / known, known };
}
/** A change in "on sale" told from the good side: more colours at full price. */
export const fullPriceChange = (c) => (c ? { ...c, change: -c.change, points: -c.points, direction: c.direction === 'steady' ? 'steady' : c.direction === 'up' ? 'down' : 'up', before: 1 - c.before, after: 1 - c.after } : null);
/** Price and discount of a shoe on a day, or the last known one before it (a sold-out shoe has no price of its own). */
export function priceAt(history, code, store, date) {
  const row = [...(history?.series?.[`${code}|${store}`] || [])].reverse().find(([d, , price]) => d <= date && price !== null);
  return row ? { date: row[0], price: row[2], discount: row[3] } : null;
}
