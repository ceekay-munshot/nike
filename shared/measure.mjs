// Every calculation behind the dashboard, in one plain file. No page code, no visits, no guesses.
// The dashboard and the written summaries use the same file, so they can never disagree.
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
export const WEEK_DAYS = 7;
export const MONTH_DAYS = 28;
export const LEAST_GOOD_DAYS = 4; // a week needs 4 good days, else "not enough days"
export const PLACE_STEP = 2; // 2 places on the best-seller page = moved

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
const tidy = (n) => Math.round(n * 1e6) / 1e6; // so that a true 2 points is never read as 1.9999999
const directionOf = (n, step) => (Math.abs(n) < step ? 'steady' : n > 0 ? 'up' : 'down');

/** Two periods against each other. Each store is compared only with itself and needs `need` good values in both periods. */
function compare(items, { earlier, later, need, label }) {
  const average = (item, span) => { const v = [...item.values].filter(([d]) => inside(d, span)).map(([, x]) => x); return v.length >= need ? mean(v) : null; };
  const both = items.map((i) => ({ ...i, before: average(i, earlier), after: average(i, later) })).filter((i) => i.before !== null && i.after !== null);
  if (!both.length) return null;
  const change = nestedMean(both, (i) => i.after - i.before);
  const points = tidy(change * 100);
  return { change, points, direction: directionOf(points, STEADY_POINTS), label, before: nestedMean(both, (i) => i.before), after: nestedMean(both, (i) => i.after), earlier, later, used: both.map((i) => i.key) };
}

/** Which days are compared for an arrow. Hidden before day 6. Days 6-13: last 3 days against the first 3. From day 14: last 7 against the 7 before. */
function arrowPeriods(start, today) {
  const n = dayNumber(start, today);
  if (n < FIRST_ARROW_DAY) return null;
  if (n < WEEKLY_ARROW_DAY) return { earlier: [start, shift(start, 2)], later: [shift(today, -2), today], need: 2, label: 'since we started' };
  return { earlier: [shift(today, -13), shift(today, -7)], later: [shift(today, -6), today], need: LEAST_GOOD_DAYS, label: 'last 7 days against the 7 days before' };
}
/** The same for "since the start": from day 14 the last 7 days against the first 7 days. */
function startPeriods(start, today) {
  if (dayNumber(start, today) < WEEKLY_ARROW_DAY) return arrowPeriods(start, today);
  return { earlier: [start, shift(start, 6)], later: [shift(today, -6), today], need: LEAST_GOOD_DAYS, label: 'last 7 days against the first 7 days' };
}

/** Has it moved? No arrow rather than a guess. */
export const changeOf = (items, start, today) => { const p = arrowPeriods(start, today); return p && compare(items, p); };
/** Has it moved since the start? This is what the three signs use. */
export const startChange = (items, start, today) => { const p = startPeriods(start, today); return p && compare(items, p); };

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
/** Sizes that sold out and sizes that came back, per day. The extra shoes are not counted. */
export function sizeEventsPerDay(events, days) {
  const sum = (day, type) => events.filter((e) => !e.extra && e.date === day && e.type === type).reduce((n, e) => n + (e.sizes?.length || 0), 0);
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

// --- weeks and months ---------------------------------------------------------------------------

const block = (start, number, length, date) => {
  const from = shift(start, (number - 1) * length), to = shift(from, length - 1);
  const last = date < to ? date : to;
  return { number, from, to, last, day: daysBetween(from, last) + 1, length, finished: date >= to };
};
const blocks = (start, date, length) => Array.from({ length: Math.max(0, Math.ceil(dayNumber(start, date) / length)) }, (_, i) => block(start, i + 1, length, date));
/** Week 1 = days 1 to 7, week 2 = days 8 to 14, and so on. "finished" = its last day is there; until then we say "so far". */
export const weeksTo = (start, date) => blocks(start, date, WEEK_DAYS);
/** Month 1 = days 1 to 28, month 2 = days 29 to 56. */
export const monthsTo = (start, date) => blocks(start, date, MONTH_DAYS);
export const dateOfDay = (start, n) => shift(start, n - 1);

const weekSpan = (week) => [week.from, week.last];
/** A week is compared with the week before from day 14 on: that is the first day with two full weeks. */
const weekPeriods = (week) => ((week.number - 1) * WEEK_DAYS + week.day < WEEKLY_ARROW_DAY ? null : { earlier: [shift(week.from, -WEEK_DAYS), shift(week.from, -1)], later: weekSpan(week), need: LEAST_GOOD_DAYS, label: 'against the week before' });

/** One number for one week: the average of the week per store (or shoe at a store), then the usual averages. */
export function weekNumber(input, week) {
  const items = buildItems(input);
  const parts = items.map((i) => { const v = [...i.values].filter(([d]) => inside(d, weekSpan(week))).map(([, x]) => x); return { key: i.key, path: i.path, family: i.family, store: i.store, shoe: i.shoe, days: v.length, value: mean(v) }; });
  const used = parts.filter((p) => p.days >= LEAST_GOOD_DAYS);
  const periods = weekPeriods(week);
  return { value: nestedMean(used, (p) => p.value), used, leftOut: parts.filter((p) => p.days < LEAST_GOOD_DAYS), change: periods && compare(items, periods) };
}

/** The shoe on a best-seller page can be a women's version. We show that place, but it never counts in a sign. */
export const isWomens = (who) => /women/i.test(who || '');

/**
 * Average place of a family on the Nike.com best-seller page over some days. It is "on the page" when it was there on more
 * than half of the days we read the page; the average is over the days it was there. With counted = true, days on which the
 * place came from a women's listing are left out.
 */
export function placeOver(rankings, family, [from, to], need = LEAST_GOOD_DAYS, counted = false, store = 'nike') {
  const read = (rankings?.stores?.[store]?.days || []).filter((d) => d.status === 'ok' && inside(d.date, [from, to]) && family in d.positions).map((d) => d.positions[family]).filter((p) => !(counted && p.position !== null && isWomens(p.who)));
  const on = read.filter((p) => p.position !== null);
  if (read.length < need) return { days: read.length, daysOn: on.length, onPage: null, place: null, womens: false };
  const onPage = on.length * 2 > read.length;
  return { days: read.length, daysOn: on.length, onPage, place: onPage ? mean(on.map((p) => p.position)) : null, womens: onPage && on.filter((p) => isWomens(p.who)).length * 2 > on.length };
}
/** Did the family move on the page? Up = 2 places better or more, or it entered the page. null = we cannot tell. */
export function placeChange(rankings, family, periods, store = 'nike') {
  if (!periods) return null;
  const { earlier, later, need, label } = periods;
  const a = placeOver(rankings, family, earlier, need, true, store), b = placeOver(rankings, family, later, need, true, store);
  if (a.onPage === null || b.onPage === null) return null;
  const both = { before: a.place, after: b.place, earlier, later, label };
  if (!a.onPage && !b.onPage) return { ...both, places: null, direction: 'steady', off: true };
  if (!a.onPage) return { ...both, places: null, direction: 'up', entered: true };
  if (!b.onPage) return { ...both, places: null, direction: 'down', left: true };
  const places = tidy(a.place - b.place); // a smaller number is a better place
  return { ...both, places, direction: directionOf(places, PLACE_STEP) };
}

/** Sizes that were sold out and came back in one week. The comparison uses only shoes at stores read well in both weeks. */
export function sizesBack({ products, history, events, family }, week) {
  const items = buildItems({ measure: 'sizes', scope: { family }, products, history });
  const readIn = (i, span) => [...i.read].filter((d) => inside(d, span)).length >= LEAST_GOOD_DAYS;
  const count = (span, only) => (events?.events || []).filter((e) => e.type === 'restock' && e.family === family && inside(e.date, span) && (!only || only.has(`${e.code}|${e.store}`))).reduce((n, e) => n + (e.sizes?.length || 0), 0);
  if (!events || !items.some((i) => readIn(i, weekSpan(week)))) return { value: null, change: null };
  const p = weekPeriods(week);
  const same = p && new Set(items.filter((i) => readIn(i, p.earlier) && readIn(i, p.later)).map((i) => `${i.shoe}|${i.store}`));
  const change = same?.size ? { before: count(p.earlier, same), after: count(p.later, same), label: p.label } : null;
  if (change) { change.sizes = change.after - change.before; change.direction = directionOf(change.sizes, 2); }
  return { value: count(weekSpan(week)), change };
}

/** The five weekly numbers of one family. */
export function weekRow({ products, families, history, events, rankings }, family, week) {
  const f = products.families.find((x) => x.id === family);
  const base = { products, families, history, scope: { family } };
  const onNike = f.brand === 'Nike' || f.brand === 'Jordan';
  return {
    family,
    sale: weekNumber({ ...base, measure: 'sale' }, week),
    discount: weekNumber({ ...base, measure: 'discount' }, week),
    sizes: f.familyLevelOnly ? null : weekNumber({ ...base, measure: 'sizes' }, week),
    back: f.familyLevelOnly ? null : sizesBack({ products, history, events, family }, week),
    place: onNike ? { ...placeOver(rankings, family, weekSpan(week)), change: placeChange(rankings, family, weekPeriods(week)) } : null,
  };
}

/** How many days of a week had at least one good price reading, and which ones. */
export function goodDays(families, week) {
  const read = new Set(familyRows(families).filter((r) => r.status === 'ok' && MAIN_STORES.includes(r.store)).map((r) => r.date));
  return Array.from({ length: week.length }, (_, i) => { const date = shift(week.from, i); return { date, state: date > week.last ? 'later' : read.has(date) ? 'good' : 'missed' }; });
}

// --- the three signs and the answer -------------------------------------------------------------

/** Fewer colours on sale is good news. */
const toneOf = (points) => (Math.abs(points) < STEADY_POINTS ? 'steady' : points < 0 ? 'good' : 'bad');
export const SIGN_NAMES = { sale: 'On sale', rivals: 'Against rivals', page: 'Best-seller page' };

/**
 * Three signs for one group, always since the start (days 6-13: "so far", with the 3-day comparison).
 * Each sign has a tone: good, bad, steady, or null when we cannot read it.
 */
export function signsFor({ group, products, families, history, rankings, start, date }) {
  const change = (measure, g) => startChange(buildItems({ measure, scope: { group: g }, products, families, history }), start, date);
  const sale = change('sale', group), rivals = change('sale', 'Rivals'), sizes = change('sizes', group);
  const gap = sale && rivals ? tidy(sale.points - rivals.points) : null;
  const periods = startPeriods(start, date);
  const moves = groupFamilies(products, group).map((family) => ({ family, change: placeChange(rankings, family, periods), womens: !!periods && placeOver(rankings, family, periods.later, 1).womens }));
  const known = moves.filter((m) => m.change);
  const up = known.filter((m) => m.change.direction === 'up').map((m) => m.family), down = known.filter((m) => m.change.direction === 'down').map((m) => m.family);
  return {
    sale: { tone: sale ? toneOf(sale.points) : null, points: sale?.points ?? null, change: sale },
    rivals: { tone: gap === null ? null : toneOf(gap), points: gap, group: sale, rivals },
    page: { tone: !known.length ? null : up.length > down.length ? 'good' : down.length > up.length ? 'bad' : 'steady', up, down, moves },
    sizes: { change: sizes }, // shown, but not a sign: fewer sizes can mean buying or less supply
    label: periods?.label ?? null,
  };
}

export const ANSWERS = { early: 'Too early to say', missing: 'Not enough data', better: 'Getting better', worse: 'Getting worse', mixed: 'Mixed', steady: 'Steady' };
/** The answer comes from these rules only, never from a written text. */
export function answerOf(signs, day) {
  if (day < WEEKLY_ARROW_DAY) return 'early';
  const tones = [signs.sale.tone, signs.rivals.tone, signs.page.tone].filter(Boolean);
  const good = tones.filter((t) => t === 'good').length, bad = tones.filter((t) => t === 'bad').length;
  if (tones.length < 2) return 'missing';
  if (good && bad) return 'mixed';
  return good >= 2 ? 'better' : bad >= 2 ? 'worse' : 'steady';
}

/** One family: do "on sale" and the best-seller page say the same? Sizes in stock are shown beside them, not counted. */
export function familySigns({ family, products, families, history, rankings, start, date }) {
  const f = products.families.find((x) => x.id === family);
  const change = (measure) => startChange(buildItems({ measure, scope: { family }, products, families, history }), start, date);
  const sale = change('sale'), page = placeChange(rankings, family, startPeriods(start, date));
  const tones = { sale: sale && toneOf(sale.points), page: page && { up: 'good', down: 'bad', steady: 'steady' }[page.direction] };
  const result = dayNumber(start, date) < WEEKLY_ARROW_DAY ? 'early' : !tones.sale || !tones.page ? 'missing' : tones.sale === tones.page ? 'agree' : 'mixed';
  const periods = startPeriods(start, date);
  return { family, sale, page, sizes: f.familyLevelOnly ? null : change('sizes'), tones, result, womens: !!periods && placeOver(rankings, family, periods.later, 1).womens };
}

/** Share of our shoe readings that worked, per store and day. A day without any visit is 0%. */
export function readingShares({ products, history, days, stores = MAIN_STORES }) {
  return stores.map((store) => {
    const shoes = products.shoes.filter((s) => store !== 'nike' || s.brand === 'Nike' || s.brand === 'Jordan'); // Nike does not sell the rivals
    const good = new Map();
    for (const s of shoes) for (const [date, status] of history?.series?.[`${s.code}|${store}`] || []) if (isShelf(status) || status === 'not_listed') good.set(date, (good.get(date) || 0) + 1);
    return { store, expected: shoes.length, days: days.map((date) => ({ date, good: good.get(date) || 0, share: (good.get(date) || 0) / shoes.length })) };
  });
}
export const LEAST_SHARE = 0.8; // under this the daily run fails and an email goes out
export const shareTone = (share) => (share >= 0.95 ? 'good' : share >= LEAST_SHARE ? 'part' : 'bad');

/** Day 1 is the first day any of our shoes was listed at any store. */
export const firstDay = (products, latest) => (products?.shoes || []).flatMap((s) => Object.values(s.stores || {}).map((x) => x.firstListed)).filter(Boolean).sort()[0] ?? latest?.date ?? '';

// --- the facts behind the written points --------------------------------------------------------

/**
 * Everything the "What changed?" points may talk about, most important first. Only numbers and our own family ids.
 * A value is the week's average, or today's number while the week has fewer than 4 good days.
 * A change is against the week before; without two weeks it is the same comparison as the arrows on the other tabs.
 */
export function reportFacts({ products, families, history, rankings, events, labels, start, date }) {
  const week = weeksTo(start, date).at(-1);
  const base = { products, families, history };
  const facts = [];
  const put = (f) => facts.push({ id: `f${facts.length + 1}`, ...f });
  const number = (measure, scope) => {
    const w = weekNumber({ ...base, measure, scope }, week), d = numberFor({ ...base, measure, scope, date, start });
    return { value: w.value ?? d.value, weekly: w.value !== null, change: w.change ?? d.change };
  };
  const groups = Object.fromEntries(GROUPS.map((g) => [g, number('sale', { group: g })]));
  for (const g of GROUPS) if (groups[g].value !== null) put({ kind: 'sale', group: g, ...groups[g], tone: g === 'Rivals' || !groups[g].change ? 'none' : toneOf(groups[g].change.points) });

  // best-seller page: the family that moved most, else the one with the best place
  const nike = products.families.filter((f) => f.brand === 'Nike' || f.brand === 'Jordan');
  const pages = nike.map((f) => {
    const w = placeOver(rankings, f.id, weekSpan(week)), today = placeOver(rankings, f.id, [date, date], 1);
    const p = w.onPage === null ? today : w;
    return { family: f.id, value: p.place, weekly: w.onPage !== null, read: p.onPage !== null, womens: p.womens, change: placeChange(rankings, f.id, weekPeriods(week)) ?? placeChange(rankings, f.id, arrowPeriods(start, date)) };
  }).filter((p) => p.read && !p.womens);
  const size = (p) => (p.change.places === null ? 100 : Math.abs(p.change.places));
  const moved = pages.filter((p) => p.change && p.change.direction !== 'steady').sort((a, b) => size(b) - size(a))[0];
  const page = moved ?? pages.filter((p) => p.value !== null).sort((a, b) => a.value - b.value)[0];
  if (page) put({ kind: 'page', family: page.family, value: page.value, weekly: page.weekly, change: page.change, tone: { up: 'good', down: 'bad' }[page.change?.direction] ?? (page.change ? 'steady' : 'none') });

  // the family whose share on sale moved most
  const counted = nike.filter((f) => !f.familyLevelOnly);
  const mover = counted.map((f) => ({ family: f.id, ...number('sale', { family: f.id }) })).filter((f) => f.change && f.change.direction !== 'steady').sort((a, b) => Math.abs(b.change.points) - Math.abs(a.change.points))[0];
  if (mover) put({ kind: 'sale', ...mover, tone: toneOf(mover.change.points) });

  for (const g of ['Established', 'Newer']) {
    const a = groups[g].change, b = groups.Rivals.change;
    if (a && b && a.label === b.label) { const gap = tidy(a.points - b.points); put({ kind: 'rivals', group: g, value: gap, weekly: groups[g].weekly, change: null, tone: toneOf(gap) }); }
  }
  const back = counted.map((f) => sizesBack({ products, history, events, family: f.id }, week).value).filter((v) => v !== null);
  if (back.length) put({ kind: 'back', value: back.reduce((a, b) => a + b, 0), weekly: true, change: null, tone: 'none' });
  for (const g of ['Established', 'Newer']) { const n = number('sizes', { group: g }); if (n.value !== null) put({ kind: 'sizes', group: g, ...n, tone: 'none' }); }
  const label = topLabel({ labels, products, store: 'footlocker', week });
  if (label) put({ kind: 'label', family: label.shoe.family, code: label.shoe.code, colour: label.shoe.colour || label.shoe.code, value: label.count, weekly: label.days >= LEAST_GOOD_DAYS, change: null, tone: 'none' });
  return { week, day: dayNumber(start, date), facts };
}

// --- the stores' own shopper labels -------------------------------------------------------------
// "1,988 purchased in the last 7 days" is the store's own label. It is not a count of sales. Labels are never added up,
// and "bought in 7 days" is never mixed with "added to cart in 24 hours". No label = the store shows none, never 0.

export const LABEL_KINDS = { bought: 'Bought in 7 days', cart: 'Added to cart in 24 hours' };
export const labelRows = (labels) => (labels?.rows || []).map((r) => Object.fromEntries(labels.columns.map((c, i) => [c, r[i]])));
/** One label of one shoe on one day: { state: 'shown' | 'not_shown' | 'not_listed' | 'not_read', count, doubtful }. */
export function labelOn(row, kind) {
  if (!row || ['error', 'blocked'].includes(row.status)) return { state: 'not_read', count: null, doubtful: false };
  if (row.status === 'not_listed') return { state: 'not_listed', count: null, doubtful: false };
  const count = row[kind];
  return { state: count === null ? 'not_shown' : 'shown', count, doubtful: !!(row.doubtful & (kind === 'bought' ? 1 : 2)) };
}
/** The shoe with the highest "bought in 7 days" on the last day of the week that has one. Extra and doubtful ones are left out. */
function topLabel({ labels, products, store, week }) {
  const mine = labelRows(labels).filter((r) => r.store === store && inside(r.date, weekSpan(week)) && labelOn(r, 'bought').state === 'shown' && !labelOn(r, 'bought').doubtful);
  const last = mine.map((r) => r.date).sort().at(-1);
  const top = mine.filter((r) => r.date === last).map((r) => ({ shoe: products.shoes.find((s) => s.code === r.code), count: r.bought })).filter((r) => r.shoe).sort((a, b) => b.count - a.count)[0];
  return top ? { ...top, date: last, days: new Set(mine.map((r) => r.date)).size } : null;
}

export const LABEL_STEP = 10; // per cent: under this a label is "about the same" as the week before
export const LABEL_WEEKS = 8;
export const LEAST_COMPARED = 20;
const labelDirection = (before, after) => { const p = tidy(((after - before) / before) * 100); return p >= LABEL_STEP ? 'up' : p <= -LABEL_STEP ? 'down' : 'steady'; };

/**
 * Do our signs move like the stores' own labels? One shoe at one store in one finished week is one comparison with the week before:
 * the last "bought in 7 days" number of each week. A sign moved together when it points the same way: fewer discounts, a better
 * place, or fewer sizes left when the label went up; the other way round when it went down; steady when it stayed about the same.
 * The extra shoes are left out. No conclusion before 8 finished weeks and 20 comparisons.
 */
export function labelCheck({ labels, products, history, rankings, start, date }) {
  const rows = labelRows(labels);
  const weeks = weeksTo(start, date), finished = weeks.filter((w) => w.finished);
  const signs = { discount: { together: 0, of: 0 }, place: { together: 0, of: 0 }, sizes: { together: 0, of: 0 } };
  let compared = 0;
  const lastIn = (code, store, w) => rows.filter((r) => r.code === code && r.store === store && inside(r.date, [w.from, w.to]) && r.bought !== null && !labelOn(r, 'bought').doubtful).sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.bought ?? null;
  const average = (list, w, valueOf) => { const v = list.filter((r) => inside(r[0], [w.from, w.to])).map(valueOf).filter((x) => x !== null && x !== undefined); return v.length >= LEAST_GOOD_DAYS ? mean(v) : null; };
  for (let i = 1; i < finished.length; i++) for (const shoe of products.shoes) for (const store of new Set(rows.map((r) => r.store))) {
    const [a, b] = [finished[i - 1], finished[i]];
    const before = lastIn(shoe.code, store, a), after = lastIn(shoe.code, store, b);
    if (!before || after === null) continue;
    compared++;
    const label = labelDirection(before, after);
    const line = history?.series?.[`${shoe.code}|${store}`] || [];
    const turned = (d) => (d === 'up' ? 'down' : d === 'down' ? 'up' : 'steady'); // less = the good way
    const step = (valueOf) => { const x = average(line, a, valueOf), y = average(line, b, valueOf); return x === null || y === null ? null : turned(directionOf(tidy((y - x) * 100), STEADY_POINTS)); };
    const place = rankings?.stores?.[store] ? placeChange(rankings, shoe.family, { earlier: [a.from, a.to], later: [b.from, b.to], need: LEAST_GOOD_DAYS, label: '' }, store) : null;
    const found = { discount: step((r) => r[3]), place: place && !place.off ? place.direction : null, sizes: step((r) => sizeShare(r[4], r[1])) };
    for (const [k, d] of Object.entries(found)) if (d) { signs[k].of++; if (d === label) signs[k].together++; }
  }
  return { week: Math.min(finished.length + (weeks.at(-1)?.finished ? 0 : 1), LABEL_WEEKS), finished: finished.length, compared, ready: finished.length >= LABEL_WEEKS && compared >= LEAST_COMPARED, signs };
}

// --- coupons ------------------------------------------------------------------------------------

export const CODE_WORDS = { yes: 'Codes allowed', no: 'No codes', unknown: 'Not shown by the store' };
/** The coupon tag of a shoe in words: "60% Off, FLASH60". */
export const couponWords = (r) => [...(r?.coupon?.offers || []), ...(r?.coupon?.codes || [])].join(', ');
/** May a code be used on this shoe at this store? Only what the store itself says. null = the store does not list the shoe. */
export function codeStatus(r) {
  if (!r || !isShelf(r.status)) return null;
  if (r.noCouponsAllowed === true) return 'no';
  return r.noCouponsAllowed === false || r.coupon ? 'yes' : 'unknown';
}
/**
 * The price with today's code, or null. Only when the store states an exact percent, the shoe is not excluded and it meets the
 * condition the store states: "sale items" = the store itself shows a higher old price; "select styles" = the shoe carries the
 * store's own tag for this code. The shelf price, the discount and "full price" never change because of it.
 */
export function priceWithCode(r, offer) {
  if (r?.status !== 'in_stock' || !(r.price > 0) || offer?.status !== 'ok' || codeStatus(r) !== 'yes') return null;
  const tag = r.coupon; // Shoe Palace: { offers: ['60% Off'], codes: ['FLASH60'] }
  const fits = (o) => {
    if (!o.code || !o.percent) return false;
    if (tag) return tag.codes?.length ? tag.codes.some((c) => c.toUpperCase() === o.code) : !!tag.offers?.some((t) => parseInt(t, 10) === o.percent);
    if (o.worksOn === 'sale items') return r.storeListPrice > r.price;
    return !o.worksOn;
  };
  const best = (offer.offers || []).filter(fits).sort((a, b) => b.percent - a.percent)[0];
  return best ? { price: r.price * (1 - best.percent / 100), code: best.code, percent: best.percent } : null;
}
