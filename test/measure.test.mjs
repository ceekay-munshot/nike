import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../shared/measure.mjs';

// Small made-up numbers, only to test the arithmetic. They never leave this folder.
const D = (n) => new Date(Date.parse('2027-01-01T12:00:00Z') + (n - 1) * 86400000).toISOString().slice(0, 10);
const columns = ['date', 'family', 'store', 'status', 'listed', 'available', 'onDiscount', 'averageDiscount', 'averageDiscountAllColours', 'partial'];
const row = (day, family, store, available, on, status = 'ok') => [D(day), family, store, status, available, available, on, 0.3, available ? 0.3 * on / available : null, 0];
const products = { families: [{ id: 'af1', group: 'Established' }, { id: 'dunk', group: 'Established' }, { id: 'aj1mid', group: 'Established', familyLevelOnly: true }, { id: 'p6000', group: 'Newer' }], shoes: [{ code: 'A', family: 'af1' }, { code: 'B', family: 'af1' }] };
const get = (rows, scope, today = 1, measure = 'sale', history) => m.numberFor({ measure, scope, products, families: { columns, rows }, history, start: D(1), date: D(today) });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('on sale: every store counts the same, and stores with fewer than 3 available colours are left out', () => {
  const r = get([row(1, 'af1', 'nike', 100, 50), row(1, 'af1', 'champs', 4, 1), row(1, 'af1', 'dtlr', 2, 2)], { family: 'af1' });
  near(r.value, 0.375);
  assert.equal(r.parts.length, 2);
});
test('a failed store is left out, and no store at all gives null, never 0', () => {
  near(get([row(1, 'af1', 'nike', 10, 5), row(1, 'af1', 'champs', null, null, 'blocked')], { family: 'af1' }).value, 0.5);
  assert.equal(get([row(1, 'af1', 'nike', null, null, 'error')], { family: 'af1' }).value, null);
});
test('a group is the simple average of its families, without Air Jordan 1 Mid and High', () => {
  near(get([row(1, 'af1', 'nike', 10, 4), row(1, 'dunk', 'nike', 100, 80), row(1, 'aj1mid', 'nike', 10, 10)], { group: 'Established' }).value, 0.6);
});
test('sizes: out of 9, "not offered" is not in stock, "not listed" and failed readings are left out', () => {
  const day = D(1);
  const history = { series: { 'A|nike': [[day, 'in_stock', 1, 0, '111111111']], 'A|champs': [[day, 'sold_out', null, null, '000000000']], 'A|dtlr': [[day, 'not_listed', null, null, null]], 'B|nike': [[day, 'in_stock', 1, 0, '111-----0']], 'B|champs': [[day, 'blocked', null, null, null]] } };
  near(get([], { family: 'af1' }, 1, 'sizes', history).value, (1 + 0 + 3 / 9) / 3);
});
test('a line uses the same stores every day: a day without one of them is a gap', () => {
  const rows = [1, 2, 3, 4].flatMap((d) => [row(d, 'af1', 'nike', 10, 5), row(d, 'af1', 'champs', 10, 0, d === 2 ? 'blocked' : 'ok')]);
  const items = m.buildItems({ measure: 'sale', scope: { family: 'af1' }, products, families: { columns, rows } });
  assert.deepEqual(m.lineOf(items, [1, 2, 3, 4].map(D)).points.map((p) => p.value), [0.25, null, 0.25, 0.25]);
});
test('a line does not change its past when a store fails today: today is the gap', () => {
  const rows = [1, 2, 3, 4].flatMap((d) => [row(d, 'af1', 'nike', 10, 5), row(d, 'af1', 'dtlr', 10, 0, d === 4 ? 'blocked' : 'ok'), row(d, 'af1', 'champs', d === 3 ? 4 : 2, 2)]);
  const line = m.lineOf(m.buildItems({ measure: 'sale', scope: { family: 'af1' }, products, families: { columns, rows } }), [1, 2, 3, 4].map(D));
  assert.deepEqual(line.points.map((p) => p.value), [0.25, 0.25, 0.25, null]);
  assert.deepEqual(line.used, ['af1|nike', 'af1|dtlr']); // Champs had enough colours on one day only
});
test('arrows: hidden before day 6, "since we started" on days 6-13, week against week from day 14', () => {
  const rows = []; for (let d = 1; d <= 20; d++) rows.push(row(d, 'af1', 'nike', 100, d <= 10 ? 50 : 40));
  assert.equal(get(rows, { family: 'af1' }, 5).change, null);
  const early = get(rows, { family: 'af1' }, 13).change;
  assert.equal(early.label, 'since we started'); near(early.points, -10); assert.equal(early.direction, 'down');
  const later = get(rows, { family: 'af1' }, 17).change; // days 11-17 against days 4-10
  assert.match(later.label, /7 days/); near(later.points, -10);
  assert.equal(get(rows, { family: 'af1' }, 9).change.direction, 'steady');
});
test('arrows: a store that comes or goes cannot create a change', () => {
  const rows = []; for (let d = 1; d <= 8; d++) { rows.push(row(d, 'af1', 'nike', 100, 50)); if (d > 5) rows.push(row(d, 'af1', 'dtlr', 100, 90)); }
  const c = get(rows, { family: 'af1' }, 8).change;
  assert.equal(c.direction, 'steady'); near(c.points, 0); assert.equal(c.used.length, 1);
});
test('discount steps use whole per cents', () => {
  assert.deepEqual([null, 0, 0.004, 0.01, 0.104, 0.105, 0.2, 0.31, 0.4, 0.41, -0.1].map((d) => m.bandOf(d)?.id ?? null), [null, 'full', 'full', 'd10', 'd10', 'd20', 'd20', 'd40', 'd40', 'd50', 'full']);
});
test('banner: under 2 points is "about the same", and no reading gives no number', () => {
  const text = (h) => h.parts.map((p) => p.text).join('');
  assert.equal(text(m.headline(0.432, 0.307)), '43 of every 100 Nike classic colours are on sale. For newer shoes it is 31.');
  assert.match(text(m.headline(0.43, 0.42)), /about the same \(42\)/);
  assert.doesNotMatch(text(m.headline(null, 0.4)), /\d/);
});
test('the best-seller place keeps "not on first page" and "not read" apart', () => {
  const rankings = { stores: { nike: { days: [{ date: D(1), status: 'ok', positions: { af1: { position: 7 }, dunk: { position: null } } }, { date: D(2), status: 'blocked' }] } } };
  assert.deepEqual([m.placeOn(rankings, 'nike', 'af1', D(1)), m.placeOn(rankings, 'nike', 'dunk', D(1)), m.placeOn(rankings, 'nike', 'af1', D(2))], [7, null, undefined]);
});
test('shops are averaged over the 9 sizes, never added up', () => {
  near(m.shopsPerSize({ status: 'in_stock', shopsHolding: { 8: 10, 9: 20 } }, ['8', '9', '10']), 10);
  assert.equal(m.shopsPerSize({ status: 'not_listed' }, ['8']), null);
});
test('new colours leave out everything that was there on day one', () => {
  const styles = { columns: ['code', 'firstSeen', 'atStart'], rows: [['A', D(1), 1], ['B', D(3), 0], ['C', D(5), 0]] };
  assert.deepEqual(m.newColours(styles).map((s) => s.code), ['C', 'B']);
});
test("Dick's: colours without an original price are not guessed", () => {
  near(m.dicksShare({ status: 'ok', available: 10, onSale: 2, saleUnknown: 2 }).value, 0.25);
  assert.equal(m.dicksShare({ status: 'ok', available: 4, onSale: 0, saleUnknown: 2 }).value, null);
});
test('sizes sold out and back are counted per day, days without events are 0', () => {
  assert.deepEqual(m.sizeEventsPerDay([{ date: D(2), type: 'sold_out', sizes: ['8', '9'] }, { date: D(2), type: 'restock', sizes: ['10'] }], m.allDays(D(1), D(2))), [{ day: D(1), soldOut: 0, back: 0 }, { day: D(2), soldOut: 2, back: 1 }]);
});
test('price on a day: a sold-out or failed day shows the last known price, never a later one', () => {
  const history = { series: { 'X|nike': [[D(1), 'in_stock', 100, 0, '111111111'], [D(2), 'sold_out', null, null, '000000000'], [D(4), 'in_stock', 70, 0.3, '111111111']] } };
  assert.deepEqual(m.priceAt(history, 'X', 'nike', D(3)), { date: D(1), price: 100, discount: 0 });
  assert.deepEqual(m.priceAt(history, 'X', 'nike', D(4)), { date: D(4), price: 70, discount: 0.3 });
  assert.equal(m.priceAt(history, 'X', 'dtlr', D(4)), null);
});

// --- weeks, signs and answers ---
const S = m.dateOfDay;
const many = (days, f) => Array.from({ length: days }, (_, i) => i + 1).flatMap(f);
const rank = (list) => ({ stores: { nike: { days: list.map(([d, positions, status = 'ok']) => ({ date: D(d), status, positions })) } } });
const at = (position, who = "Men's Shoes") => ({ position, who });
const all = { families: [{ id: 'af1', group: 'Established', brand: 'Nike' }, { id: 'dunk', group: 'Established', brand: 'Nike' }, { id: 'aj1mid', group: 'Established', brand: 'Jordan', familyLevelOnly: true }, { id: 'p6000', group: 'Newer', brand: 'Nike' }, { id: 'samba', group: 'Rivals', brand: 'adidas' }], shoes: [{ code: 'A', family: 'af1', brand: 'Nike' }, { code: 'Z', family: 'samba', brand: 'adidas' }] };
const last = (list) => list[list.length - 1];

test('weeks and months: 29 Dec to 4 Jan is week 1, 5 to 11 Jan is week 2, month 1 is days 1 to 28', () => {
  const start = '2026-12-29';
  assert.deepEqual(m.weeksTo(start, '2027-01-07').map((w) => [w.number, w.from, w.to, w.day, w.finished]), [[1, '2026-12-29', '2027-01-04', 7, true], [2, '2027-01-05', '2027-01-11', 3, false]]);
  assert.equal(last(m.weeksTo(start, '2027-01-11')).finished, true);
  assert.deepEqual(m.monthsTo(start, '2027-01-26').map((w) => [w.number, w.from, w.to, w.finished]), [[1, '2026-12-29', '2027-01-25', true], [2, '2027-01-26', '2027-02-22', false]]);
  assert.equal(S(start, 14), '2027-01-11');
});
test('a week needs 4 good days, and a store with fewer is left out', () => {
  const rows = many(7, (d) => [row(d, 'af1', 'nike', 10, 5), row(d, 'af1', 'champs', 10, 1, d <= 4 ? 'blocked' : 'ok')]);
  const input = { measure: 'sale', scope: { family: 'af1' }, products: all, families: { columns, rows } };
  assert.equal(m.weekNumber(input, last(m.weeksTo(D(1), D(3)))).value, null);
  const w = m.weekNumber(input, last(m.weeksTo(D(1), D(7))));
  near(w.value, 0.5); assert.equal(w.used.length, 1); assert.equal(w.leftOut[0].days, 3);
});
test('week against week: nothing before day 14, then the same stores only', () => {
  const rows = many(16, (d) => [row(d, 'af1', 'nike', 100, d <= 7 ? 50 : 40), ...(d > 7 ? [row(d, 'af1', 'dtlr', 100, 90)] : [])]);
  const week = (today, n = 2) => m.weekNumber({ measure: 'sale', scope: { family: 'af1' }, products: all, families: { columns, rows } }, m.weeksTo(D(1), D(today))[n - 1]);
  assert.equal(week(13).change, null);
  near(week(14).change.points, -10); assert.equal(week(14).change.used.length, 1);
  assert.equal(week(16, 1).change, null); // week 1 has no week before
  assert.equal(week(16, 3).change, null); // 2 days are not enough
});
test('a true change of 2 points counts as moved, 1.9 does not', () => {
  const change = (a, b) => { const rows = many(14, (d) => [row(d, 'af1', 'nike', 1000, d <= 7 ? a : b)]); return m.startChange(m.buildItems({ measure: 'sale', scope: { family: 'af1' }, products: all, families: { columns, rows } }), D(1), D(14)).direction; };
  assert.equal(change(420, 400), 'down'); assert.equal(change(420, 401), 'steady'); assert.equal(change(290, 310), 'up');
});
test('change since the start: day 6 to 13 as before, from day 14 the last 7 days against the first 7', () => {
  const rows = many(30, (d) => [row(d, 'af1', 'nike', 100, d <= 7 ? 50 : d <= 23 ? 45 : 30)]);
  const items = m.buildItems({ measure: 'sale', scope: { family: 'af1' }, products: all, families: { columns, rows } });
  assert.equal(m.startChange(items, D(1), D(5)), null);
  assert.equal(m.startChange(items, D(1), D(13)).label, 'since we started');
  near(m.startChange(items, D(1), D(30)).points, -20);
  near(m.changeOf(items, D(1), D(23)).points, 0);
});
test('best-seller page: moved by 2 places, entered, left, off the page, and women\'s listings never count', () => {
  const w = (a, b, days = 14) => m.placeChange(rank(many(days, (d) => [[d, { af1: d <= 7 ? a : b }]])), 'af1', { earlier: [D(1), D(7)], later: [D(8), D(14)], need: 4, label: 'x' });
  assert.equal(w(at(9), at(7)).direction, 'up'); assert.equal(w(at(9), at(8)).direction, 'steady'); assert.equal(w(at(7), at(9)).direction, 'down');
  assert.equal(w(at(null), at(20)).entered, true); assert.equal(w(at(20), at(null)).left, true);
  assert.equal(w(at(null), at(null)).direction, 'steady');
  assert.equal(w(at(20, "Women's Shoes"), at(4)), null);
  assert.equal(w(at(9), at(7), 9), null); // the page was read on 2 days only in the second period
  const over = m.placeOver(rank([[1, { af1: at(4) }], [2, { af1: at(6) }], [3, { af1: at(8) }], [4, { af1: at(null) }], [5, {}, 'blocked']]), 'af1', [D(1), D(7)]);
  assert.deepEqual([over.days, over.daysOn, over.place], [4, 3, 6]);
  assert.equal(m.placeOver(rank(many(4, (d) => [[d, { af1: at(5, "Women's Shoes") }]])), 'af1', [D(1), D(7)]).womens, true);
});
test('sizes that came back are counted per week, and compared for shoes read well in both weeks', () => {
  const history = { series: { 'A|nike': many(14, (d) => [[D(d), 'in_stock', 1, 0, '111111111']]), 'A|champs': many(14, (d) => [[D(d), d < 8 ? 'blocked' : 'in_stock', 1, 0, d < 8 ? null : '111111111']]) } };
  const e = (d, store, sizes) => ({ date: D(d), type: 'restock', family: 'af1', code: 'A', store, sizes });
  const events = { events: [e(2, 'nike', ['8']), e(9, 'nike', ['8', '9', '10']), e(10, 'champs', ['8', '9', '10', '11']), { ...e(9, 'nike', ['12']), type: 'sold_out' }] };
  const r = m.sizesBack({ products: all, history, events, family: 'af1' }, m.weeksTo(D(1), D(14))[1]);
  assert.equal(r.value, 7); assert.equal(r.change.sizes, 2); assert.equal(r.change.direction, 'up');
  assert.equal(m.sizesBack({ products: all, history, events, family: 'af1' }, m.weeksTo(D(1), D(3))[0]).value, null);
});
const world = (days, sale, places) => ({ products: all, history: { series: {} }, families: { columns, rows: many(days, (d) => ['af1', 'dunk', 'p6000', 'samba'].map((f) => row(d, f, 'nike', 100, sale(f, d)))) }, rankings: rank(many(days, (d) => [[d, places(d)]])), start: D(1), date: D(days) });
const signs = (group, w) => { const s = m.signsFor({ group, ...w }); return [s.sale.tone, s.rivals.tone, s.page.tone, m.answerOf(s, m.dayNumber(w.start, w.date))]; };
test('three signs: on sale, against rivals, best-seller page', () => {
  const calm = () => ({ af1: at(5), dunk: at(9), p6000: at(12) });
  // sales end for everyone: classics 10 points fewer, rivals 10 points fewer -> good, but level with rivals
  assert.deepEqual(signs('Established', world(14, (f, d) => (d <= 7 ? 50 : 40), calm)), ['good', 'steady', 'steady', 'steady']);
  // classics fall by 10, rivals by 2 -> better than rivals too
  assert.deepEqual(signs('Established', world(14, (f, d) => (d <= 7 ? 50 : f === 'samba' ? 48 : 40), calm)), ['good', 'good', 'steady', 'better']);
  assert.deepEqual(signs('Established', world(14, (f, d) => (d <= 7 ? 50 : f === 'samba' ? 50 : 60), calm)), ['bad', 'bad', 'steady', 'worse']);
  assert.deepEqual(signs('Newer', world(14, (f, d) => (d <= 7 ? 50 : f === 'samba' ? 50 : 40), (d) => ({ p6000: at(d <= 7 ? 10 : 14) }))), ['good', 'good', 'bad', 'mixed']);
  // one family up and one down cancel out
  assert.equal(signs('Established', world(14, () => 50, (d) => ({ af1: at(d <= 7 ? 9 : 4), dunk: at(d <= 7 ? 4 : 9) })))[2], 'steady');
});
test('the answer: too early before day 14, not enough data with fewer than 2 signs', () => {
  const calm = () => ({ af1: at(5) });
  assert.deepEqual(signs('Established', world(5, () => 50, calm)), [null, null, null, 'early']);
  assert.deepEqual(signs('Established', world(13, (f, d) => (d <= 7 ? 50 : 40), calm)).slice(0, 1).concat(signs('Established', world(13, () => 50, calm))[3]), ['good', 'early']);
  const s = (a, b, c) => m.answerOf({ sale: { tone: a }, rivals: { tone: b }, page: { tone: c } }, 14);
  assert.deepEqual([s('good', null, null), s('good', 'good', null), s('good', 'steady', 'steady'), s('good', 'bad', 'steady'), s('bad', 'bad', 'steady'), s('good', 'good', 'bad'), s('steady', 'steady', null)], ['missing', 'better', 'steady', 'mixed', 'worse', 'mixed', 'steady']);
});
test('per family: agree only when both say the same, too early before day 14', () => {
  const w = world(14, (f, d) => (d <= 7 ? 50 : 40), (d) => ({ af1: at(d <= 7 ? 9 : 4), dunk: at(5), p6000: at(3, "Women's Shoes") }));
  const r = (family, x = w) => m.familySigns({ family, ...x }).result;
  assert.deepEqual([r('af1'), r('dunk'), r('p6000')], ['agree', 'mixed', 'missing']);
  assert.equal(r('af1', { ...w, date: D(13) }), 'early');
});
test('readings that worked: rivals are not expected at Nike, a missed day is 0%', () => {
  const history = { series: { 'A|nike': [[D(1), 'in_stock', 1, 0, '1']], 'Z|nike': [[D(1), 'not_listed', null, null, null]], 'A|dtlr': [[D(1), 'sold_out', null, null, '0']], 'Z|dtlr': [[D(1), 'blocked', null, null, null]] } };
  const r = m.readingShares({ products: all, history, days: [D(1), D(2)], stores: ['nike', 'dtlr'] });
  assert.deepEqual(r.map((s) => [s.expected, ...s.days.map((d) => d.share)]), [[1, 1, 0], [2, 0.5, 0]]);
  assert.deepEqual([1, 0.95, 0.9, 0.8, 0.79, 0].map(m.shareTone), ['good', 'good', 'part', 'part', 'bad', 'bad']);
});

// --- shopper labels and coupons ---
const labelFile = (rows) => ({ columns: ['date', 'code', 'store', 'status', 'bought', 'cart', 'doubtful'], rows });
test('labels: "not shown", "not listed" and "not read" stay apart, and none of them is 0', () => {
  const [a, b, c, d] = m.labelRows(labelFile([[D(1), 'A', 'footlocker', 'ok', 5, null, 1], [D(1), 'B', 'footlocker', 'not_shown', null, null, 0], [D(1), 'C', 'footlocker', 'not_listed', null, null, 0], [D(1), 'D', 'footlocker', 'error', null, null, 0]]));
  assert.deepEqual([m.labelOn(a, 'bought'), m.labelOn(a, 'cart')], [{ state: 'shown', count: 5, doubtful: true }, { state: 'not_shown', count: null, doubtful: false }]);
  assert.deepEqual([b, c, d, undefined].map((r) => m.labelOn(r, 'bought').state), ['not_shown', 'not_listed', 'not_read', 'not_read']);
});
/** n weeks: shoe A's label rises 20% every week, its discount falls, its place gets better and its sizes stay. */
function labelWorld(weeks, { shoes = [{ code: 'A', family: 'af1' }], codes = ['A'] } = {}) {
  const days = Array.from({ length: weeks * 7 }, (_, i) => i + 1), w = (d) => Math.floor((d - 1) / 7);
  return {
    start: D(1), date: D(weeks * 7), products: { ...products, shoes },
    labels: labelFile(days.flatMap((d) => codes.map((c) => [D(d), c, 'footlocker', 'ok', Math.round(100 * 1.2 ** w(d)), 999, 0]))),
    history: { series: Object.fromEntries(codes.map((c) => [`${c}|footlocker`, days.map((d) => [D(d), 'in_stock', 100, 0.5 - 0.04 * w(d), '111111111'])])) },
    rankings: { stores: { footlocker: { days: days.map((d) => ({ date: D(d), status: 'ok', positions: { af1: { position: 40 - 3 * w(d), who: "Men's" } } })) } } },
  };
}
test('labels against our signs: week by week, with no conclusion before 8 finished weeks and 20 comparisons', () => {
  const early = m.labelCheck({ ...labelWorld(1), date: D(3) });
  assert.deepEqual([early.week, early.ready, early.compared], [1, false, 0]);
  const seven = m.labelCheck({ ...labelWorld(8), date: D(50) });
  assert.deepEqual([seven.week, seven.finished, seven.ready], [8, 7, false]);
  const few = m.labelCheck(labelWorld(8));
  assert.deepEqual([few.finished, few.compared, few.ready], [8, 7, false]); // 8 weeks, but only 7 comparisons
  assert.deepEqual(few.signs, { discount: { together: 7, of: 7 }, place: { together: 7, of: 7 }, sizes: { together: 0, of: 7 } });
  const three = ['A', 'B', 'C'];
  assert.equal(m.labelCheck(labelWorld(8, { codes: three, shoes: three.map((code) => ({ code, family: 'af1' })) })).ready, true);
});
test('labels against our signs: extra shoes, doubtful labels and "added to cart" are never used', () => {
  const w = labelWorld(3, { codes: ['A', 'EXTRA'] });
  assert.equal(m.labelCheck(w).compared, 2);
  w.labels.rows.forEach((r) => { if (r[0] > D(14)) r[6] = 1; });
  assert.equal(m.labelCheck(w).compared, 1);
  w.labels.rows.forEach((r) => { r[4] = null; });
  assert.equal(m.labelCheck(w).compared, 0);
});
test('codes: only what the store says', () => {
  const r = (more) => ({ status: 'in_stock', price: 109.99, storeListPrice: 120, ...more });
  assert.deepEqual([r({ noCouponsAllowed: true }), r({ noCouponsAllowed: false }), r({}), r({ coupon: { offers: ['60% Off'], codes: ['FLASH60'] } }), { status: 'not_listed' }].map(m.codeStatus), ['no', 'yes', 'unknown', 'yes', null]);
  const offer = { status: 'ok', offers: [{ words: 'x', code: 'XTRA20', percent: 20, worksOn: 'sale items', conditions: [] }] };
  near(m.priceWithCode(r({ noCouponsAllowed: false }), offer).price, 87.992);
  assert.equal(m.priceWithCode(r({ noCouponsAllowed: true }), offer), null, 'left out by the store');
  assert.equal(m.priceWithCode(r({}), offer), null, 'the store does not say');
  assert.equal(m.priceWithCode(r({ noCouponsAllowed: false, storeListPrice: 109.99 }), offer), null, 'not a sale item');
  assert.equal(m.priceWithCode(r({ noCouponsAllowed: false }), { status: 'error' }), null);
  assert.equal(m.priceWithCode(r({ noCouponsAllowed: false }), { status: 'ok', offers: [{ words: 'up to 60% off', conditions: [] }] }), null, 'no exact percent');
  const flash = { status: 'ok', offers: [{ code: 'FLASH60', percent: 60, worksOn: 'select styles' }, { code: 'FLASH30', percent: 30, worksOn: 'select styles' }] };
  near(m.priceWithCode(r({ coupon: { offers: ['30% Off'], codes: ['FLASH30'] } }), flash).price, 76.993);
  assert.equal(m.priceWithCode(r({ noCouponsAllowed: false }), flash), null, 'select styles, and this shoe has no tag');
});
