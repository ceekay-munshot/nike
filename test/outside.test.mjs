import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { codeIn, offerOf, percentForCode, readOffers } from '../scripts/lib/offers-page.mjs';
import { readRelease, resultsReleases, visitResults } from '../scripts/lib/nike-results.mjs';
import { TRIAL_VERSION, askSerpApi, budgetFor, choose, cleanLink, codeInAddress, googleDue, joinTrends, questionsFor, matchOf, mergeGoogle, priceFrom, readShoe, readTrends, visitGoogle } from '../scripts/lib/google.mjs';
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

// Google: small answers in the shape that SerpApi describes in public.
const jd = { id: 'jdsports', name: 'JD Sports', host: 'jdsports.com' };
const config = JSON.parse(fs.readFileSync(new URL('../config/google.json', import.meta.url), 'utf8'));
test('Google prices: the exact seller, the right website and the right shoe, else "not sure"', () => {
  const panda = shoe('DD1391-100'), colour = 'White/White/Black';
  const offer = { name: 'JD Sports', link: 'https://www.jdsports.com/pdp/nike-dunk/DD1391-100', title: 'Nike Dunk Low', extracted_price: 99.5 };
  assert.deepEqual(priceFrom([offer], jd, panda, colour), { price: 99.5, matchedBy: 'style code in the page address', link: offer.link });
  assert.equal(priceFrom([{ ...offer, name: 'JD Sports Outlet' }], jd, panda, colour).price, undefined);
  assert.equal(priceFrom([{ ...offer, link: 'https://jdsports.com.example.test/DD1391-100' }], jd, panda, colour).price, undefined);
  assert.equal(priceFrom([{ ...offer, link: 'https://www.jdsports.com/x' }], jd, panda, colour).reason.slice(0, 8), 'not sure');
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
  assert.deepEqual([config.plans.small.mostPerWeek, config.plans.small.mostPerMonth, config.trial.mostSearches], [50, 220, 20]);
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

const fl = { id: 'finishline', name: 'Finish Line', host: 'finishline.com' };
const V5 = 'White/Vast Grey/College Grey/Black';
test('Google: a usual shop title is fine when our code is in the page address, and another code is refused whatever the title says', () => {
  const v5 = shoe('HJ5228-001'), samba = shoe('B75806');
  const offer = (link, more) => ({ name: 'JD Sports', title: "Men's Nike V5 RNR Casual Shoes", link, extracted_price: 70, ...more });
  const at = (link, more, s = v5) => priceFrom([offer(link, more)], jd, s, 'Black/Anthracite/Black');
  assert.equal(at('https://www.jdsports.com/pdp/mens-nike-v5-rnr-casual-shoes/prod2873459/HJ5228/001?srsltid=abc').price, 70);
  assert.equal(at('https://www.jdsports.com/pdp/mens-nike-v5-rnr-casual-shoes/prod2873459/HJ5228/001?srsltid=abc').link, 'https://www.jdsports.com/pdp/mens-nike-v5-rnr-casual-shoes/prod2873459/HJ5228/001');
  assert.match(at('https://www.jdsports.com/pdp/mens-nike-v5-rnr-casual-shoes/prod2873459/HJ5228/104').reason, /another code: HJ5228-104/);
  assert.match(at('https://www.jdsports.com/pdp/x/prod1/HJ5228/104', { title: 'Nike V5 RNR HJ5228-001 Black Anthracite' }).reason, /another code/, 'the address wins over the title');
  assert.match(at('https://www.jdsports.com/pdp/kids-nike-v5-rnr/prod1/HJ5228/001', { title: "Big Kids' Nike V5 RNR" }).reason, /kids/);
  assert.match(at('https://www.example.test/HJ5228/001').reason, /link goes to example.test/);
  assert.match(at('https://www.jdsports.com/pdp/mens-nike-v5-rnr-casual-shoes/prod2873459').reason, /^not sure/);
  assert.equal(at('https://www.jdsports.com/pdp/x/prod2873459', { title: 'Nike V5 RNR Black Anthracite' }).matchedBy, 'model and colour');
  assert.equal(at('https://www.jdsports.com/pdp/x/prod9/B75806/100', { title: 'adidas Samba' }, samba).price, 70, 'a code without a colour part needs only the style');
  assert.match(at('https://www.jdsports.com/pdp/x/prod9/HJ5228', { title: 'Nike V5 RNR' }).reason, /only HJ5228, without the colour/);
  assert.equal(at('https://www.jdsports.com/pdp/x/prod9/HJ5228/001', { extracted_price: undefined }).reason, 'no price');
  assert.equal(priceFrom([{ name: 'Finish Line', title: 'x', link: 'https://www.finishline.com/store/product/a/prod795?styleId=HJ5228&colorId=001&utm=1', extracted_price: 80 }], fl, v5, '').link, 'https://www.finishline.com/store/product/a/prod795?styleId=HJ5228&colorId=001');
  assert.equal(priceFrom([offer('https://www.jdsports.com/x')], fl, v5, '').reason, 'not in the list of sellers');
  assert.deepEqual([codeInAddress('https://www.jdsports.com/pdp/mens-nike-air-force-1/prod2873459'), codeInAddress('https://www.jdsports.com/p/CW2288-111')], [null, { style: 'CW2288', colour: '111' }]);
  assert.equal(cleanLink('https://serpapi.com/search.json?api_key=SECRET'), null);
});
test('Google: which product is opened first, and a second one only when the first gave no sure price', async () => {
  const v5 = shoe('HJ5228-104');
  const r = (title, source, more) => ({ title, source, immersive_product_page_token: title, extracted_price: 95, ...more });
  const list = [r('Nike Pegasus 41', 'JD Sports'), r("Women's Nike V5 RNR", 'JD Sports'), r('Nike V5 RNR Toddler', 'JD Sports'), r('Nike V5 RNR', 'Shop X'), r('Nike V5 RNR Shoes', 'Shop Y', { multiple_sources: true }), r("Men's Nike V5 RNR Casual", 'Finish Line'), r('Nike V5 RNR HJ5228-104', 'Shop Z')];
  assert.deepEqual(choose(list, [jd, fl], v5, V5).map((x) => x.r.source), ['Finish Line', 'Shop Y'], 'our stores first, then several sellers; one other seller is never opened, also with our code in the title');
  assert.deepEqual(questionsFor(v5, V5, [jd, fl]), ["Nike Men's V5 RNR White Vast Grey College Grey", "Nike Men's V5 RNR JD Sports Finish Line"]);
  assert.deepEqual(questionsFor(shoe('B75806'), '', [jd])[0], "adidas Men's Samba OG");
  const go = async (sellersOf) => { const asked = []; const out = await readShoe(v5, V5, [jd, fl], async (p) => { asked.push(p.page_token || p.q); return { json: p.q ? { shopping_results: list } : { product_results: { stores: sellersOf(p.page_token) } } }; }); return { asked, ...out }; };
  const sold = (code, price = 66) => [{ name: 'JD Sports', title: "Men's Nike V5 RNR Casual Shoes", link: `https://www.jdsports.com/pdp/v5/prod1/${code}`, extracted_price: price }, { name: 'Shop X', title: 'Nike V5 RNR', link: 'https://shop.example.test/', extracted_price: 50 }];
  const one = await go(() => sold('HJ5228/104'));
  assert.deepEqual([one.asked.length, one.prices.jdsports.price, one.prices.finishline.reason], [2, 66, 'not in the list of sellers']);
  assert.deepEqual(one.answer.opened[0].sellers.map((s) => [s.seller, s.accepted, s.why]), [['JD Sports', true, 'style code in the page address'], ['Shop X', false, 'another seller']]);
  const two = await go((t) => (t.includes('Casual') ? sold('HJ5228/001') : [{ name: 'Finish Line', title: 'V5', link: 'https://www.finishline.com/pdp/a/prod1/HJ5228/104', extracted_price: 71 }]));
  assert.deepEqual([two.asked.length, two.asked[1], two.asked[3], two.prices.finishline.price], [4, "Men's Nike V5 RNR Casual", 'Nike V5 RNR Shoes', 71]);
  assert.deepEqual(two.answer.questions[0].soldByOurStores.map((x) => [x.place, x.seller]), [[1, 'JD Sports'], [2, 'JD Sports'], [3, 'JD Sports'], [6, 'Finish Line']]);
  assert.match(two.prices.jdsports.reason, /another code: HJ5228-001/, 'the clear reason of the first product stays');
  const never = await go(() => [{ name: 'Shop X', title: 'Nike V5 RNR', link: 'https://shop.example.test/', extracted_price: 50 }]);
  assert.deepEqual([never.asked.length, never.prices.jdsports.reason], [4, 'not in the list of sellers']);
});
test('Google trial: final only when readable, once for each version, inside 20 searches, and the key is never saved', async () => {
  const today = '2026-12-29', codes = config.trial.codes;
  const colours = Object.fromEntries(CONFIG.shoes.map((s) => [s.code, s.code])); // pretend colours, so each first question is different
  let current = null; // the second question names the stores, for the same shoe
  const world = (sells) => async (p) => {
    if (p.engine === 'google_trends') return { json: { interest_over_time: { timeline_data: [{ timestamp: '1766275200', values: p.q.split(',').map((query) => ({ query, extracted_value: 50 })) }] } } };
    if (p.engine === 'google_shopping') current = CONFIG.shoes.find((s) => p.q.includes(s.code))?.code ?? current;
    if (p.engine === 'google_shopping') return { json: { shopping_results: [{ title: shoe(current).name, source: `Shop ${p.q}`, multiple_sources: true, immersive_product_page_token: current, serpapi_immersive_product_api: 'https://serpapi.com/x?api_key=SECRET-KEY' }] } };
    return sells(p.page_token);
  };
  const list = (c, ok) => ({ json: { product_results: { stores: [{ name: 'Shop X', title: 'x', link: 'https://shop.example.test/', extracted_price: 1 }, ...(ok ? [{ name: 'JD Sports', title: 'x', link: `https://www.jdsports.com/pdp/a/prod1/${c.replace('-', '/')}`, extracted_price: 60 }] : [])] } } });
  const go = (sells, days = []) => visitGoogle({ days, date: today, shoes: CONFIG.shoes, colours, config, key: 'SECRET-KEY', ask: world(sells) });

  const good = await go((c) => list(c, true));
  assert.deepEqual([good.trial.done, good.trial.version, good.trial.sure], [true, TRIAL_VERSION, { jdsports: 5, finishline: 0 }]);
  assert.ok(good.trial.searches <= 20 && good.searches <= 50);
  assert.equal(good.prices['CW2288-111'].jdsports.price, 60);
  assert.equal(good.prices['CW2288-111'].finishline, undefined, 'a store that did not pass is not read');
  assert.equal(Object.keys(good.prices).length, 20);
  assert.ok(!JSON.stringify(good).includes('SECRET-KEY') && !JSON.stringify(good).includes('serpapi.com'));
  assert.deepEqual(Object.keys(good.answers.shoes), codes);

  const none = await go((c) => list(c, false));
  assert.deepEqual([none.trial.done, none.trial.sure, none.prices], [true, { jdsports: 0, finishline: 0 }, undefined], 'no JD Sports in any list: not available, from readable answers');
  assert.equal(none.trial.searches, 20, 'two questions and two products for each of the 5 shoes');

  const broken = await go((c) => (c === codes[2] ? { json: { other: 1 } } : list(c, true)));
  assert.deepEqual([broken.trial.done, Object.keys(broken.trial.shoes).length, broken.prices], [false, 4, undefined], 'an answer that looks different is no result');
  const later = await go((c) => list(c, true), [{ date: '2026-12-28', google: { ...broken } }]);
  assert.deepEqual([later.trial.done, Object.keys(later.answers.shoes)], [true, [codes[2]]], 'only the missing shoe is asked again');

  const due = (google, date = today) => googleDue({ days: [{ date: '2026-12-28', google }, ...(date === today ? [{ date, google: { connected: true, searches: 0 } }] : [])], date, shoes: CONFIG.shoes, config });
  const { answers, ...saved } = none;
  assert.equal(due(saved), false);
  assert.equal(due({ ...saved, trial: { ...saved.trial, version: undefined } }), true, 'a trial by the first rules runs once more');
  assert.equal(due({ ...saved, searches: 49, trial: undefined }), false, 'one search left is not enough for a shoe');
  assert.equal(mergeGoogle({ connected: true, readAt: 'a', reason: 'old problem' }, { connected: true, readAt: 'b' }).reason, undefined);
});
test('Google searches: a name that is missing in the answer makes it unreadable, never a zero', () => {
  assert.equal(readTrends({ interest_over_time: { timeline_data: [{ timestamp: '1766275200', values: [{ query: 'air force 1', extracted_value: 5 }] }] } }, { af1: 'air force 1', dunk: 'nike dunk' }), null);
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
