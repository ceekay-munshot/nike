import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProduct, parseVariants, parseCategory, readState } from '../scripts/lib/footlocker-page.mjs';
import { rankList } from '../scripts/lib/rankings.mjs';
import { fixture, shoe, copy, footLockerPage } from './helpers.mjs';

const read = (data, code, store = 'footlocker') => parseProduct(readState(footLockerPage({ status: '@api/SUCCEEDED', data })), shoe(code), store, 'u').reading;

test('Foot Locker: Panda Dunk matches what was seen by hand on 29 Dec (69.99, sizes 10-12 only)', () => {
  const r = read(fixture('footlocker-panda-dunk.json'), 'DD1391-100');
  assert.equal(r.status, 'in_stock');
  assert.equal(r.price, 69.99);
  assert.equal(r.discount, 0.4168);
  assert.deepEqual(r.sizesIn, ['10', '10.5', '11', '11.5', '12']);
  assert.deepEqual(r.sizesOut, ['8', '8.5', '9', '9.5']);
  assert.equal(r.noCouponsAllowed, true);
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
  assert.equal(read(fixture('footlocker-panda-dunk.json'), 'DD1391-100').shopsHolding['10'], 3);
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
  for (const v of off.styleVariants) if (v.sku === 'D1391100') v.active = false;
  assert.equal(parseVariants(off).some((v) => v.code === 'D1391100'), false);
});
test('Best-seller page: position is the first appearance; absent is null, never zero', () => {
  const list = parseCategory({ search: fixture('footlocker-best.json') });
  const ranks = rankList(list.items.map((i) => [i]));
  assert.equal(ranks.af1.position, 2);
  assert.equal(ranks.aj1high.position, null);
  assert.equal(ranks.aj1high.note, 'not on first page');
  assert.equal(parseCategory({ search: { products: [] } }), null);
});
