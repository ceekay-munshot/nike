import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeRun } from '../scripts/lib/merge.mjs';
import { countFamily } from '../scripts/lib/build.mjs';
import { easternDate } from '../scripts/lib/dates.mjs';
import { buildAll } from '../scripts/lib/build.mjs';
import { familiesAt } from '../scripts/lib/families-at.mjs';
import { CONFIG } from '../scripts/lib/sizes.mjs';
import { shoe, build, reading, run, copy } from './helpers.mjs';

const C = 'CW2288-111';
const one = [shoe(C)];
const D = (n) => `2026-01-${String(n).padStart(2, '0')}`;
const day = (n, status, more) => mergeRun(null, run(D(n), [reading(C, 'dtlr', status, D(n), more)]));
const types = (days) => build(days, one)['events.json'].events.map((e) => `${e.date} ${e.type}${e.scope ? `/${e.scope}` : ''}${e.sizes ? ` ${e.sizes}` : ''}`);
const both = { price: 115, sizesIn: ['8', '9'], sizesOut: [] };
const only8 = { price: 115, sizesIn: ['8'], sizesOut: ['9'] };
const none = { sizesIn: [], sizesOut: ['8', '9'] };

test('Running the same day twice adds nothing', () => {
  const r = run(D(1), [reading(C, 'dtlr', 'in_stock', D(1), both)]);
  const first = mergeRun(null, r);
  const again = mergeRun(copy(first), r);
  assert.deepEqual(again, first);
  const second = run(D(1), [reading(C, 'dtlr', 'in_stock', D(1), { ...both, hour: 15 })]);
  second.startedAt = `${D(1)}T15:43:00.000Z`;
  const after = mergeRun(copy(first), second);
  assert.equal(Object.keys(after.readings).length, 1);
  assert.deepEqual(after.earlierToday, {});
  assert.deepEqual(types([after]), []);
  assert.equal(build([after], one)['history.json'].series[`${C}|dtlr`].length, 1);
});
test('Restock needs a good "sold out" reading first', () => {
  assert.deepEqual(types([day(1, 'in_stock', only8), day(2, 'in_stock', both)]), [`${D(2)} restock 9`]);
  assert.deepEqual(types([day(1, 'in_stock', both), day(2, 'blocked'), day(3, 'in_stock', both)]), []);
  assert.deepEqual(types([day(1, 'error'), day(2, 'in_stock', both)]), []);
  // A size the store did not show before is not a restock.
  assert.deepEqual(types([day(1, 'in_stock', { price: 115, sizesIn: ['8'], sizesOut: [] }), day(2, 'in_stock', both)]), []);
});
test('A failed day between sold out and in stock still gives exactly one restock', () => {
  assert.deepEqual(types([day(1, 'sold_out', none), day(2, 'blocked'), day(3, 'in_stock', both), day(4, 'in_stock', both)]), [`${D(3)} restock 8,9`]);
});
test('Sold out: some sizes, then the whole shoe', () => {
  assert.deepEqual(types([day(1, 'in_stock', both), day(2, 'in_stock', only8), day(3, 'sold_out', none)]), [`${D(2)} sold_out/some_sizes 9`, `${D(3)} sold_out/whole_shoe 8`]);
});
test('A failed reading is never sold out: the last good value stays, marked stale with its date', () => {
  const out = build([day(1, 'in_stock', both), day(2, 'blocked')], one);
  const cell = out['latest.json'].readings[`${C}|dtlr`];
  assert.equal(cell.status, 'blocked');
  assert.equal(cell.stale, true);
  assert.equal(cell.price, undefined);
  assert.deepEqual([cell.lastGood.date, cell.lastGood.price, cell.lastGood.status], [D(1), 115, 'in_stock']);
  assert.deepEqual(out['history.json'].series[`${C}|dtlr`][1], [D(2), 'blocked', null, null, null]);
});
test('A later failure on the same day does not wipe out a good reading, and a retry replaces a failure', () => {
  const good = day(1, 'in_stock', both);
  mergeRun(good, run(D(1), [reading(C, 'dtlr', 'blocked', D(1), { hour: 15 })]));
  assert.equal(good.readings[`${C}|dtlr`].status, 'in_stock');
  const bad = day(1, 'error');
  mergeRun(bad, run(D(1), [reading(C, 'dtlr', 'in_stock', D(1), { ...both, hour: 15 })]));
  assert.equal(bad.readings[`${C}|dtlr`].status, 'in_stock');
});
test('A real change between two runs on one day is kept', () => {
  const d = day(1, 'sold_out', none);
  mergeRun(d, run(D(1), [reading(C, 'dtlr', 'in_stock', D(1), { ...both, hour: 15 })]));
  assert.deepEqual(types([d]), [`${D(1)} restock 8,9`]);
});
test('Disappeared only after 3 good "not listed" days in a row; failures do not count', () => {
  const a = [day(1, 'in_stock', both), day(2, 'not_listed'), day(3, 'not_listed')];
  assert.deepEqual(types(a), []);
  assert.deepEqual(types([...a, day(4, 'blocked')]), []);
  const gone = [...a, day(4, 'blocked'), day(5, 'not_listed'), day(6, 'not_listed')];
  assert.deepEqual(types(gone), [`${D(5)} disappeared`]);
  const out = build(gone, one);
  assert.equal(out['products.json'].shoes[0].stores.dtlr.disappearedOn, D(5)); // kept and marked, never swapped
  assert.deepEqual(types([...gone, day(7, 'in_stock', both)]), [`${D(5)} disappeared`, `${D(7)} new/back_at_store`]);
});
test('A shoe a store never listed does not "disappear"; when it arrives it is new', () => {
  const days = [1, 2, 3, 4].map((n) => day(n, 'not_listed'));
  assert.deepEqual(types(days), []);
  assert.deepEqual(types([...days, day(5, 'in_stock', both)]), [`${D(5)} new/shoe_at_store`]);
});
test('Price change: recorded once, compared with the last real price, big jumps flagged', () => {
  const at = (n, price) => day(n, 'in_stock', { ...both, price });
  const e = build([at(1, 115), day(2, 'sold_out', none), at(3, 80)], one)['events.json'].events.find((x) => x.type === 'price_change');
  assert.deepEqual([e.from, e.to, e.since, e.check], [115, 80, D(1), undefined]);
  const jump = build([at(1, 115), at(2, 40)], one);
  assert.equal(jump['events.json'].events[0].check, true);
  assert.deepEqual(jump['latest.json'].readings[`${C}|dtlr`].flags, ['price_moved_over_50_percent']);
});
test('Family counts: sold-out colours are listed but never discounted; the reference price wins', () => {
  const n = countFamily({ status: 'ok', colours: [['A', 115, 115, 1, 0], ['B', 79.98, 79.98, 1, 0], ['C', 5, 115, 0, 0], ['D', null, null, 0, 0]] }, new Map([['B', 120]]));
  assert.deepEqual([n.listed, n.available, n.onDiscount, n.averageDiscount], [4, 2, 1, 0.3335]);
  assert.equal(countFamily({ status: 'blocked' }, new Map()), null);
});
test('New colours: the first day is the starting point, later first sightings are new', () => {
  const fam = (n, colours) => mergeRun(null, run(D(n), [], { store: 'nike', families: [{ family: 'v5rnr', store: 'nike', status: 'ok', readAt: `${D(n)}T11:17:00.000Z`, url: 'u', colours }] }));
  const c = (code, justIn = 0) => ({ code, title: `V5 ${code}`, price: 95, original: 95, inStock: 1, justIn });
  const out = build([fam(1, [c('A')]), fam(2, [c('A'), c('B', 1)]), fam(3, [c('A'), c('B', 1)])], one);
  const news = out['events.json'].events;
  assert.deepEqual(news.map((e) => [e.date, e.code, e.type, e.justIn]), [[D(2), 'B', 'new', true]]);
  assert.deepEqual(out['families.json'].newColours.map((x) => x.code), ['B']);
});
test('Health shows a plain message and fails a store under 80%', () => {
  const out = build([day(1, 'blocked')])['health.json'];
  assert.equal(out.stores.dtlr.ok, false);
  assert.equal(out.stores.dtlr.expected, 20);
  assert.equal(out.stores.nike.expected, 15);
  assert.match(out.stores.dtlr.message, /Please check/);
});
test('Dates are US Eastern', () => {
  assert.equal(easternDate('2026-12-30T03:00:00Z'), '2026-12-29');
  assert.equal(easternDate('2026-07-01T04:30:00Z'), '2026-07-01');
});
test('Readings made under different rules are never compared, and newer rules replace the same day', () => {
  const old = day(1, 'in_stock', both);
  const next = day(2, 'sold_out', none);
  next.readings[`${C}|dtlr`].rules = 2;
  assert.deepEqual(types([old, next]), []);
  const again = reading(C, 'dtlr', 'sold_out', D(1), { ...none, hour: 15 });
  again.rules = 2;
  const same = mergeRun(copy(old), run(D(1), [again]));
  assert.equal(same.readings[`${C}|dtlr`].status, 'sold_out');
  assert.deepEqual(same.earlierToday, {});
  assert.deepEqual(types([same]), []);
});

test('Extra shoes are read and followed, but never in the 20, the reference or the counts of readings', () => {
  assert.deepEqual([CONFIG.shoes.length, CONFIG.extra.map((s) => s.code)], [20, ['IQ5495-005', 'IH4363-100']]);
  const X = 'IQ5495-005';
  const at = (n, price) => mergeRun(null, run(D(n), [reading(C, 'dtlr', 'in_stock', D(n), both), reading(X, 'dtlr', 'in_stock', D(n), { ...both, price })]));
  const files = buildAll({ days: [at(1, 185), at(2, 150)], shoes: one, extra: CONFIG.extra, familiesAt, now: 'n' });
  assert.deepEqual([files['products.json'].shoes.map((s) => s.code), files['products.json'].extra.map((s) => [s.code, s.extra])], [[C], [[X, true], ['IH4363-100', true]]]);
  assert.equal(files['history.json'].series[`${X}|dtlr`].length, 2);
  assert.deepEqual(files['events.json'].events.map((e) => [e.code, e.type, e.extra]), [[X, 'price_change', true]]);
  const without = buildAll({ days: [at(1, 185), at(2, 150)], shoes: one, familiesAt, now: 'n' });
  assert.deepEqual(files['families.json'], without['families.json']);
  const h = files['health.json'].stores.dtlr ?? Object.values(files['health.json'].stores).find((s) => (s.id ?? s.store) === 'dtlr');
  const h0 = without['health.json'].stores.dtlr ?? Object.values(without['health.json'].stores).find((s) => (s.id ?? s.store) === 'dtlr');
  assert.deepEqual([h.expected, h.received, h.extraReceived], [h0.expected, h0.received, 1]);
});
test('A catch-up run adds new facts to a good reading, but never touches its price, sizes or time', () => {
  const first = mergeRun(null, run(D(1), [{ ...reading(C, 'footlocker', 'in_stock', D(1), both), rules: 2 }]));
  const later = { ...run(D(1), [{ ...reading(C, 'footlocker', 'in_stock', D(1), { price: 80, sizesIn: ['8'], sizesOut: ['9'], hour: 16 }), rules: 2, facts: 2, storeReleaseDate: '2020-01-01', noCouponsAllowed: true }]), mode: 'failed', startedAt: `${D(1)}T16:00:00.000Z` };
  const r = mergeRun(copy(first), later).readings[`${C}|footlocker`];
  const before = first.readings[`${C}|footlocker`];
  assert.deepEqual([r.price, r.sizesIn, r.readAt], [before.price, before.sizesIn, before.readAt]);
  assert.deepEqual([r.storeReleaseDate, r.noCouponsAllowed, r.facts], ['2020-01-01', true, 2]);
  assert.deepEqual(types([mergeRun(copy(first), later)]), []);
});
