import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProduct, parseVariants, parseCategory, readState, readButtons, checkButtons } from '../scripts/lib/footlocker-page.mjs';
import { rankList } from '../scripts/lib/rankings.mjs';
import { CONFIG } from '../scripts/lib/sizes.mjs';
import { fixture, shoe, copy, footLockerPage } from './helpers.mjs';

const read = (data, code, store = 'footlocker') => parseProduct(readState(footLockerPage({ status: '@api/SUCCEEDED', data })), shoe(code), store, 'u').reading;

test('Trap: sizes that only ship to Puerto Rico are sold out for a US shopper, as the website itself shows', () => {
  const d = fixture('footlocker-panda-dunk.json');
  const ten = d.sizes.find((s) => s.size === '10.0');
  assert.ok(ten.active && ten.inventory.inventoryAvailableForShip, 'the raw data claims size 10 is available');
  assert.deepEqual(ten.inventory.inventoryAvailableRegions, ['PR']);
  const r = read(d, 'DD1391-100');
  assert.equal(r.status, 'sold_out');
  assert.equal(r.price, null);
  assert.deepEqual(r.sizesOnlyOutsideMainland, ['10', '10.5', '11', '11.5', '12']);
  assert.deepEqual([r.otherSizesIn, r.otherSizesPrice], [['13'], 69.99]);
  assert.equal(r.noCouponsAllowed, true);
});
test('Our stock agrees with the "Sold Out" labels on the size buttons; a difference is flagged', () => {
  const d = fixture('footlocker-panda-dunk.json');
  const buttons = readButtons(fixture('footlocker-panda-buttons.html'));
  assert.equal(buttons.size, 17);
  assert.equal(checkButtons(d.sizes, buttons), 'matches');
  buttons.set(10, true);
  assert.equal(checkButtons(d.sizes, buttons), 'differs: 10');
  assert.equal(checkButtons(d.sizes, new Map()), 'not_checked');
});
test('Champs: Panda Dunk is 109.99 there', () => {
  const r = read(fixture('champs-panda-dunk.json'), 'DD1391-100', 'champs');
  assert.equal(r.price, 109.99);
  assert.equal(r.store, 'champs');
  assert.equal(r.noCouponsAllowed, false);
});
test('Trap: prices of dead sizes are never used', () => {
  const d = fixture('champs-panda-dunk.json');
  const dead = d.sizes.filter((s) => !s.active).map((s) => s.price.salePrice);
  assert.ok(dead.includes(80.5), 'the real page does carry old prices on dead sizes');
  const r = read(d, 'DD1391-100', 'champs');
  assert.equal(r.price, 109.99);
  assert.equal(r.highestPrice, undefined);
  for (const s of d.sizes) s.active = false;
  const none = read(d, 'DD1391-100', 'champs');
  assert.equal(none.status, 'sold_out');
  assert.equal(none.price, null);
  assert.equal(none.discount, null);
});
test('Trap: New Balance 530 is a women\'s listing, so sizes are converted to men\'s', () => {
  const r = read(fixture('footlocker-nb530.json'), 'MR530SG');
  assert.deepEqual(r.sizesIn, ['8', '8.5', '9.5']); // women's 9.5, 10 and 11
  assert.equal(r.listedAsWomens, true);
});
test('A women\'s size without a men\'s label is left out, not guessed', () => {
  const d = fixture('footlocker-nb530.json');
  for (const s of d.sizes) delete s.dualSize;
  assert.equal(read(d, 'MR530SG').status, 'error');
});
test('Number of shops holding a size is counted', () => {
  assert.equal(read(fixture('champs-panda-dunk.json'), 'DD1391-100', 'champs').shopsHolding['10'], 3); // the sample is cut to 3 shops
});
test('The page must carry our exact style code', () => {
  const r = read(fixture('footlocker-panda-dunk.json'), 'IM4415-201');
  assert.equal(r.status, 'error');
  assert.match(r.reason, /Wrong shoe/);
});
test('A missing shoe is "not_listed"; a broken page is "error"; neither is "sold_out"', () => {
  assert.equal(parseProduct(readState(footLockerPage(fixture('footlocker-not-listed.json'))), shoe('HJ5228-104'), 'footlocker', 'u').reading.status, 'not_listed');
  assert.equal(parseProduct(readState(footLockerPage({ status: '@api/FAILED', statusCode: 500, errors: [{ code: 500 }] })), shoe('CW2288-111'), 'footlocker', 'u').reading.status, 'error');
  assert.equal(parseProduct(readState('<html>new layout</html>'), shoe('CW2288-111'), 'footlocker', 'u').reading.status, 'error');
});
test('A size that is active but cannot be shipped is not counted as in stock', () => {
  const d = fixture('footlocker-panda-dunk.json');
  for (const s of d.sizes) s.inventory.inventoryAvailableForShip = false;
  assert.equal(read(d, 'DD1391-100').status, 'sold_out');
});
test('Family colours: only live sizes and live prices count', () => {
  const d = fixture('footlocker-panda-dunk.json');
  const panda = parseVariants(d).find((v) => v.code === 'D1391100');
  assert.deepEqual([panda.price, panda.original], [69.99, 120]);
  const off = copy(d);
  for (const v of off.styleVariants) if (v.sku === 'D1391100') v.inventory.inventoryAvailableRegions = ['PR'];
  const gone = parseVariants(off).find((v) => v.code === 'D1391100');
  assert.deepEqual([gone.inStock, gone.price], [0, null]);
});
test('Best-seller page: position is the first appearance; absent is null, never zero', () => {
  const list = parseCategory({ search: fixture('footlocker-best.json') });
  const ranks = rankList(list.items.map((i) => [i]));
  assert.equal(ranks.af1.position, 2);
  assert.equal(ranks.aj1high.position, null);
  assert.equal(ranks.aj1high.note, 'not on first page');
  assert.equal(parseCategory({ search: { products: [] } }), null);
});

test('Extra shoe: the exact code is read, with the release date the store shows', () => {
  const extra = CONFIG.extra.find((s) => s.code === 'IQ5495-005');
  const d = fixture('footlocker-extra-royal.json');
  const r = parseProduct(readState(footLockerPage({ status: '@api/SUCCEEDED', data: d })), extra, 'footlocker', 'u').reading;
  assert.deepEqual([r.status, r.price, r.storeReleaseDate, r.noCouponsAllowed, r.facts], ['in_stock', 185, '2026-10-10', true, 2]);
});
