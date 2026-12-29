import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readDicksPage, confirmShoe, countDicks } from '../scripts/lib/dicks-page.mjs';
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
