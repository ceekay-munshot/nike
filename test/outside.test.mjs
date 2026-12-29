import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { codeIn, offerOf, percentForCode, readOffers } from '../scripts/lib/offers-page.mjs';
import { readRelease, resultsReleases, visitResults } from '../scripts/lib/nike-results.mjs';
import { askSerpApi, budgetFor, joinTrends, matchOf, mergeGoogle, priceFrom, readTrends, visitGoogle } from '../scripts/lib/google.mjs';
import { buildOutside, mergeOutside } from '../scripts/lib/outside-build.mjs';
import { CONFIG } from '../scripts/lib/sizes.mjs';
import { fixture, shoe } from './helpers.mjs';

test("Offers: each store's own words, the code, its percent and what it works on", () => {
  const champs = readOffers('champs', fixture('champs-home-offers.html')).offers[0];
  assert.deepEqual([champs.code, champs.percent, champs.worksOn], ['XTRA20', 20, 'sale items']); // not the "up to 60%"
  assert.match(champs.words, /^Shop up to 60% off, plus 20% off sale items with code XTRA20!/);
  assert.deepEqual(champs.conditions, ['Exclusions apply']);
  const palace = readOffers('shoepalace', fixture('shoepalace-flash-sale.html')).offers;
  assert.ok(palace.some((o) => o.code === 'FLASH60' && o.percent === 60 && o.worksOn === 'select styles'));
  const dtlr = readOffers('dtlr', fixture('dtlr-top-bar.html')).offers;
  assert.equal(dtlr[0].words, 'WINTER SAVINGS UP TO 60% OFF | SHOP NOW');
  assert.equal(dtlr[0].code, undefined);
});
test('Offers for students, birthdays or members are personal: never shown as an offer for everybody', () => {
  const nike = readOffers('nike', fixture('nike-promo-page.html'));
  assert.deepEqual(nike.offers, []);
  assert.ok(nike.personal >= 3);
  assert.equal(readOffers('nike', '<html>something else</html>'), null, 'a page we do not know is a failed reading, not "no offer"');
});
test('Codes: "code required" is no code, and "up to" is no exact percent', () => {
  assert.equal(codeIn('Extra savings, code required'), null);
  assert.equal(codeIn('Use code save15 today'), 'SAVE15');
  assert.equal(percentForCode('Up to 40% off with code DEAL'), null);
  assert.equal(offerOf('10% off orders over $50 with code TEN10').conditions[0], 'orders over $50');
});

test("Nike's official results: the rows Nike prints, checked against its own percentages", () => {
  const now = readRelease(fixture('nike-results-581.html'));
  assert.deepEqual([now.end, now.endBefore], ['2026-11-30', '2025-11-30']);
  assert.deepEqual(now.rows.map((r) => [r.id, r.now, r.before, r.change]), [['total', 11023, 12427, -11], ['sportswear', 5444, 6484, -16], ['jordan', 1673, 1915, -13], ['naFootwear', 3325, 3542, -6], ['digital', null, null, -13]]);
  const before = readRelease(fixture('nike-results-575.html'));
  assert.deepEqual(before.rows.map((r) => [r.id, r.change]), [['total', -4], ['sportswear', null], ['jordan', null], ['naFootwear', 1], ['digital', -13]]);
  assert.deepEqual(resultsReleases(fixture('nike-results-list.html')).slice(0, 2).map((r) => r.id), [581, 575]);
});
test('Results that do not agree with the printed percentage are not saved: the old numbers stay, with a warning', async () => {
  const wrong = fixture('nike-results-581.html').replaceAll('11,023', '10,023');
  assert.match(readRelease(wrong).problem, /our own sum/);
  const known = { status: 'ok', checkedAt: '2026-12-01T12:00:00.000Z', quarters: [{ release: 575, rows: [] }] };
  const visitor = { store: { origin: 'https://investors.example.test' }, raw: async (path) => ({ status: 200, text: /detail/.test(String(path)) ? wrong : fixture('nike-results-list.html') }), mayVisit: async () => null, get: async () => ({ kind: 'error', reason: 'x' }), waitTurn: async () => {} };
  const r = await visitResults(visitor, known, '2026-12-29T12:00:00.000Z');
  assert.equal(r.status, 'error');
  assert.deepEqual(r.quarters, known.quarters);
  assert.equal(await visitResults(visitor, { ...known, checkedAt: '2026-12-27T12:00:00.000Z' }, '2026-12-29T12:00:00.000Z'), null, 'once a week only');
});

// Google: SerpApi has not been asked yet (no key). These small answers follow its public description.
const jd = { id: 'jdsports', name: 'JD Sports', host: 'jdsports.com' };
const config = JSON.parse(fs.readFileSync(new URL('../config/google.json', import.meta.url), 'utf8'));
test('Google prices: the exact seller, the right website and the right shoe, else "not sure"', () => {
  const panda = shoe('DD1391-100'), colour = 'White/White/Black';
  const offer = { name: 'JD Sports', link: 'https://www.jdsports.com/pdp/nike-dunk/DD1391-100', title: 'Nike Dunk Low', extracted_price: 99.5 };
  assert.deepEqual(priceFrom([offer], jd, panda, colour), { price: 99.5, matchedBy: 'style code' });
  assert.equal(priceFrom([{ ...offer, name: 'JD Sports Outlet' }], jd, panda, colour).price, undefined);
  assert.equal(priceFrom([{ ...offer, link: 'https://jdsports.com.example.test/DD1391-100' }], jd, panda, colour).price, undefined);
  assert.equal(priceFrom([{ ...offer, link: 'https://www.jdsports.com/x' }], jd, panda, colour).reason, 'not sure it is the same shoe');
  assert.equal(matchOf({ title: 'Nike Dunk Low White Black' }, panda, colour), 'model and colour');
  assert.equal(matchOf({ title: "Kids' Nike Dunk Low White Black" }, panda, colour), null);
});
test('Without a key nothing is asked. With a key the limits hold, and the key is never in a message', async () => {
  let asked = 0;
  assert.deepEqual(await visitGoogle({ days: [], date: '2026-12-29', shoes: CONFIG.shoes, colours: {}, config, key: undefined, ask: async () => { asked++; } }), { connected: false });
  assert.equal(asked, 0);
  const res = await askSerpApi({ q: 'x' }, { key: 'SECRET-KEY', fetchImpl: async () => { throw new Error('https://serpapi.com/?api_key=SECRET-KEY'); } });
  assert.ok(!JSON.stringify(res).includes('SECRET'));
  const seen = [];
  const out = await visitGoogle({ days: [], date: '2026-12-29', shoes: CONFIG.shoes, colours: {}, config, key: 'k', ask: async (p) => { seen.push(p.engine); return { json: { shopping_results: [] } }; } });
  assert.equal(out.trial.searches <= config.trial.mostSearches, true);
  assert.equal(out.prices, undefined, 'no store passed the trial, so the other shoes are not read');
  assert.equal(out.searches, seen.length);
  assert.equal(budgetFor([{ date: '2026-12-28', google: { searches: 49 } }], '2026-12-29', config.plans.small).left, 1);
  assert.deepEqual([config.plans.small.mostPerWeek, config.plans.small.mostPerMonth, config.trial.mostSearches], [50, 220, 12]);
  assert.equal(mergeGoogle({ connected: true, readAt: 'a', searches: 3 }, { connected: true, readAt: 'a', searches: 3 }).searches, 3, 'saving twice counts once');
});
test('Google searches: two answers on one scale, and names with too few searches are named', () => {
  const week = (t, values) => ({ timestamp: String(Date.parse(t) / 1000), values: Object.entries(values).map(([query, extracted_value]) => ({ query, extracted_value })) });
  const one = readTrends({ interest_over_time: { timeline_data: [week('2026-12-13', { 'air force 1': 80, 'nike v5 rnr': 0 }), week('2026-12-20', { 'air force 1': 100, 'nike v5 rnr': 0 })] } }, { af1: 'air force 1', v5rnr: 'nike v5 rnr' });
  const two = readTrends({ interest_over_time: { timeline_data: [week('2026-12-13', { 'air force 1': 40, 'adidas samba': 20 }), week('2026-12-20', { 'air force 1': 50, 'adidas samba': 30 })] } }, { af1: 'air force 1', samba: 'adidas samba' });
  const all = joinTrends(one, two);
  assert.deepEqual(all.weeks[1], { from: '2026-12-20', values: { af1: 100, v5rnr: 0, samba: 60 } });
  assert.deepEqual(all.tooFew, ['v5rnr']);
});

const stores = [{ id: 'nike' }, { id: 'footlocker' }, { id: 'champs' }, { id: 'shoepalace' }, { id: 'dtlr' }];
const label = (status, count) => ({ status, url: 'u', readAt: '2026-12-29T11:40:00Z', ...(count && { bought: { count, minutes: 10080, words: `${count} purchased in the last 7 days` } }) });
test('Extra sources: a good reading is never replaced, saving twice changes nothing, and files are made from the days', () => {
  const day = { date: '2026-12-29' };
  const run = { labels: { rows: { 'A|footlocker': label('ok', 528), 'B|footlocker': label('error') }, again: { 'A|footlocker': label('ok', 529) } }, offers: { champs: { status: 'ok', readAt: 'x', offers: [] }, dtlr: { status: 'error', reason: 'r' } }, google: { connected: false } };
  mergeOutside(day, run);
  const first = structuredClone(day);
  mergeOutside(day, run);
  assert.deepEqual(day, first);
  mergeOutside(day, { labels: { rows: { 'A|footlocker': label('ok', 600), 'B|footlocker': label('not_shown') } }, offers: { champs: { status: 'error' } } });
  assert.equal(day.labels.rows['A|footlocker'].bought.count, 528);
  assert.equal(day.labels.rows['B|footlocker'].status, 'not_shown');
  assert.equal(day.offers.champs.status, 'ok');
  const { files, health } = buildOutside({ days: [day], stores, now: 'n' });
  assert.deepEqual(files['labels.json'].rows, [['2026-12-29', 'A', 'footlocker', 'ok', 528, null, 0], ['2026-12-29', 'B', 'footlocker', 'not_shown', null, null, 0]]);
  assert.deepEqual([health.google.ok, files['google.json'].connected], [null, false]);
});
test('The alarm for an extra source goes off only after 3 bad days in a row', () => {
  const at = (n, status) => ({ date: `2027-01-0${n}`, labels: { rows: { 'A|footlocker': label(status, status === 'ok' ? 5 : undefined) } } });
  const alarm = (days) => { const h = buildOutside({ days, stores, now: 'n' }).health.labels; return [h.badDays, h.alarm]; };
  assert.deepEqual(alarm([at(1, 'ok'), at(2, 'error'), at(3, 'error')]), [2, false]);
  assert.deepEqual(alarm([at(1, 'ok'), at(2, 'error'), { date: '2027-01-03' }, at(4, 'blocked')]), [3, true]);
  assert.deepEqual(alarm([at(1, 'error'), at(2, 'error'), at(3, 'error'), at(4, 'not_shown')]), [0, false]);
});
