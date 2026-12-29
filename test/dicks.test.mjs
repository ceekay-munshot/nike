import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readDicksPage, confirmShoe, countDicks, readTopSellers } from '../scripts/lib/dicks-page.mjs';
import { mergeDicks, planDicks } from '../scripts/lib/dicks-plan.mjs';
import { readDicks } from '../scripts/dicks.mjs';
import { buildDicks } from '../scripts/lib/dicks-build.mjs';
import { CONFIG } from '../scripts/lib/sizes.mjs';

const html = (name) => fs.readFileSync(new URL(`./fixtures/dicks-${name}.html`, import.meta.url), 'utf8');
const shoe = (code) => CONFIG.shoes.find((s) => s.code === code);

const never = JSON.parse(fs.readFileSync(new URL('../config/dicks.json', import.meta.url), 'utf8')).neverByStyleNumber;

test("Dick's: a shoe counts when the photo name carries its exact code, or when its style number is on one colour only", () => {
  const page = readDicksPage(html('v5rnr'));
  assert.equal(page.openColour, 'Black/Anth/Grey/Silver');
  assert.equal(page.pictureCode, 'HJ5228004');
  const ours = confirmShoe(page, shoe('HJ5228-004'));
  assert.equal(ours.confirmed, true);
  assert.equal(ours.matchedBy, 'photo name');
  const other = confirmShoe(page, shoe('HJ5228-001'), never);
  assert.equal(other.confirmed, true);
  assert.equal(other.matchedBy, 'style number');
  assert.equal(other.colour, 'Black/Anthracite');
});
test("Dick's: HJ5228-104 stays not confirmed, and a picture with another code stops a match by style number", () => {
  const page = readDicksPage(html('v5rnr'));
  page.colours.push({ ...page.colours[2], name: 'Black/Metallic Silv/White', styleNumbers: ['HJ5228104'] }); // left out when this page was trimmed
  assert.equal(confirmShoe(page, shoe('HJ5228-104')).confirmed, true, 'without the exception it would match');
  const r = confirmShoe(page, shoe('HJ5228-104'), never);
  assert.equal(r.confirmed, false);
  assert.match(r.reason, /Black\/Metallic Silver\/White/);
  const moved = { ...page, openColour: 'Black/Anthracite' }; // the picture says 004, the style number of that colour says 001
  assert.equal(confirmShoe(moved, shoe('HJ5228-001'), never).confirmed, false);
  assert.equal(confirmShoe({ ...page, colours: page.colours.map((c) => ({ ...c, styleNumbers: ['HJ5228001'] })) }, shoe('HJ5228-001')).confirmed, false);
});
test("Dick's: back-order is not in stock, and there is no price when nothing can be bought", () => {
  const ours = confirmShoe(readDicksPage(html('v5rnr')), shoe('HJ5228-004'));
  assert.equal(ours.status, 'sold_out');
  assert.equal(ours.sizes, '000000000');
  assert.equal(ours.price, null);
  assert.deepEqual(ours.backOrder, CONFIG.sizes);
});
test("Dick's: one style number on every colour proves nothing (Gazelle)", () => {
  const page = readDicksPage(html('gazelle'));
  assert.ok(page.colours.every((c) => c.styleNumbers.includes('JI2061')));
  assert.equal(confirmShoe(page, { ...shoe('JQ8385'), code: 'JI2061' }).confirmed, false);
});
test("Dick's: sizes the page gives no stock for are 'not shown', never sold out", () => {
  const page = readDicksPage(html('samba'));
  const c = page.colours.find((x) => x.name === 'Olive/Cream White/Olive');
  assert.equal(c.inStock, 0);
  assert.equal(c.notShown, c.sizes.length);
  assert.equal(countDicks([c]).stockNotShown, 1);
  assert.equal(countDicks([c]).available, 0);
});
test("Dick's: on sale is counted only when the page shows an original price, else it is unknown", () => {
  const { colours } = readDicksPage(html('v5rnr'));
  const n = countDicks(colours);
  assert.deepEqual([n.listed, n.available, n.onSale, n.saleUnknown, n.storeOnly], [4, 3, 1, 0, 1]);
  const m = countDicks(colours.map((c) => ({ ...c, original: null })));
  assert.deepEqual([m.onSale, m.saleUnknown], [0, 3]);
});
test("Dick's: stops after 2 refusals and stays inside the daily limits", async () => {
  const pages = ['af1', 'p6000', 'v5rnr', 'samba'].map((family) => ({ family, url: `https://example.test/${family}` }));
  const asked = [];
  const r = await readDicks({ pages, wait: async () => {}, open: async (p) => { asked.push(p.family); return { kind: 'refused', credits: 1, reason: 'no' }; } });
  assert.deepEqual(asked, ['af1', 'p6000']);
  assert.equal(r.families.v5rnr.status, 'not_read');
  const costly = await readDicks({ pages, wait: async () => {}, open: async () => ({ kind: 'ok', credits: 8, html: html('v5rnr') }) });
  assert.equal(costly.pages, 2);
});
test("Dick's: has its own file, and a day without it says so", async () => {
  const pages = [{ family: 'v5rnr', url: 'https://example.test/v5' }];
  const dicks = await readDicks({ pages, wait: async () => {}, open: async () => ({ kind: 'ok', credits: 1, html: html('v5rnr'), readAt: '2026-12-29T12:00:00.000Z' }) });
  const built = buildDicks({ days: [{ date: '2026-12-29', dicks }], shoes: CONFIG.shoes, now: 'x' });
  assert.equal(built.file.readings['HJ5228-004'].confirmed, true);
  assert.equal(built.file.readings['CW2288-111'].status, 'not_read');
  assert.equal(built.file.rows.length, 1);
  const next = buildDicks({ days: [{ date: '2026-12-29', dicks }, { date: '2026-12-30' }], shoes: CONFIG.shoes, now: 'x' });
  assert.equal(next.health.ok, false);
  assert.equal(next.file.readings['HJ5228-004'].stale, true);
  assert.equal(next.file.readings['HJ5228-004'].lastGood.date, '2026-12-29');
});

const config = JSON.parse(fs.readFileSync(new URL('../config/dicks.json', import.meta.url), 'utf8'));
test("Dick's: the Top Seller badge is read from the real list page, and no place is saved when the page is not sorted by Top Sellers", () => {
  const top = readTopSellers(html('casual-list'), config.pages);
  assert.deepEqual([top.status, top.sortedBy, top.shown, top.total], ['ok', 'Most Relevant', 48, 646]);
  assert.deepEqual(top.badges, [{ family: 'aj1low', name: 'Air Jordan 1 Low Shoes', page: '20nikmrjrdn1lwwhtnke' }]);
  const sorted = html('casual-list').replace('value="0" selected="true"', 'value="0"').replace('value="1"', 'value="1" selected="true"');
  assert.equal(typeof readTopSellers(sorted, config.pages).badges[0].position, 'number');
  assert.equal(readTopSellers('<html>nothing</html>', config.pages).status, 'error');
});
const names = (plan) => plan.pages.map((p) => (p.badges ? 'badges' : p.family));
const state = (failed) => Object.fromEntries(config.pages.map((p) => [p.family, { status: failed.includes(p.family) ? 'blocked' : 'ok' }]));
test("Dick's: one of yesterday's failed families comes first and the others last, so two refusals cannot cost the pages that work", () => {
  const first = planDicks({ config, today: undefined, before: { families: state(['af1', 'nb1906r']) }, date: '2026-12-30' });
  assert.equal(first.pages.length, config.pages.length + 1);
  assert.deepEqual([names(first)[0], names(first).at(-1)].sort(), ['af1', 'nb1906r']);
  assert.equal(names(first).at(-2), 'badges');
  const next = planDicks({ config, today: undefined, before: { families: state(['af1', 'nb1906r']) }, date: '2026-12-31' });
  assert.notEqual(names(next)[0], names(first)[0], 'they take turns');
});
test("Dick's: a failed family gets one more try the same day, inside 14 pages and 15 credits", () => {
  assert.deepEqual([config.mostPages, config.mostCredits, config.mostRefusals], [14, 15, 2]);
  const run1 = { startedAt: 'a', readAt: 'a', pages: 10, credits: 10, refusals: 1, families: state(['af1']), shoes: { X: { confirmed: true, readAt: 'a' } }, topSellers: { status: 'ok' } };
  const day = mergeDicks(null, run1);
  const plan = planDicks({ config, today: day, before: null, date: '2026-12-30' });
  assert.deepEqual([names(plan), plan.limits.mostPages, plan.limits.mostCredits], [['af1'], 4, 5]);
  const after = mergeDicks(day, { startedAt: 'b', readAt: 'b', pages: 1, credits: 1, refusals: 1, families: { af1: { status: 'blocked' } }, shoes: {} });
  assert.deepEqual([after.pages, after.credits, after.families.af1.tries, after.shoes.X.confirmed], [11, 11, 2, true]);
  assert.equal(planDicks({ config, today: after, before: null, date: '2026-12-30' }), null, 'no third try');
  assert.deepEqual(mergeDicks(after, { startedAt: 'b', pages: 1, credits: 1, refusals: 1, families: {}, shoes: {} }), after, 'saving twice changes nothing');
  assert.equal(mergeDicks(day, { startedAt: 'c', readAt: 'c', pages: 1, credits: 1, refusals: 0, families: { dunk: { status: 'blocked' } }, shoes: {} }).families.dunk.status, 'ok', 'a good page is never replaced');
});
test("Dick's: the badge gets its own part in the file, by day", () => {
  const topSellers = { status: 'ok', readAt: 'r', url: 'u', sortedBy: 'Most Relevant', shown: 48, total: 646, badges: [{ family: 'v5rnr', name: 'V5', page: 'v5' }, { family: null, name: 'Other', page: 'x' }] };
  const dicks = { readAt: 'r', pages: 1, credits: 1, refusals: 0, families: {}, shoes: { 'HJ5228-004': { code: 'HJ5228-004', confirmed: true, status: 'in_stock', readAt: 'r', url: 'https://example.test/p/v5-shoe/v5' } }, topSellers };
  const { file } = buildDicks({ days: [{ date: '2026-12-29', dicks }], shoes: CONFIG.shoes, now: 'x' });
  assert.deepEqual([file.topSellers.families, file.topSellers.shoes, file.topSellers.days], [['v5rnr'], ['HJ5228-004'], [{ date: '2026-12-29', status: 'ok', families: ['v5rnr'] }]]);
});
