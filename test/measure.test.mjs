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
