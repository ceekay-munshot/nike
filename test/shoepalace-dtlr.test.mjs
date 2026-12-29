import test from 'node:test';
import assert from 'node:assert/strict';
import { parseShopProduct, hasExactCode, couponOf, collectionItem, readShopifyStore, releaseDateOf } from '../scripts/lib/shopify-store.mjs';
import { storeById } from '../config/stores.mjs';
import { fixture, shoe, copy } from './helpers.mjs';

test('Shoe Palace: Panda Dunk is 99.98, and the discount uses our original price, not theirs', () => {
  const p = fixture('shoepalace-panda-dunk.json');
  const r = parseShopProduct(p, shoe('DD1391-100'), 'shoepalace', 'u');
  assert.equal(r.price, 99.98);
  assert.equal(r.storeListPrice, 115); // their "original" is wrong
  assert.equal(r.discount, 0.1668); // (120 - 99.98) / 120
  assert.equal(r.uploadedByStore, '2020-06-30'); // upload date, never called a launch date
});
test('Trap: DTLR sold-out shoe with a junk price gives no price at all', () => {
  const p = fixture('dtlr-nb1906r-sold-out.json');
  assert.equal(p.variants[0].price, 2998, 'the real page shows 29.98 for a 155 dollar shoe');
  const r = parseShopProduct(p, shoe('M1906RER'), 'dtlr', 'u');
  assert.equal(r.status, 'sold_out');
  assert.equal(r.price, null);
  assert.equal(r.discount, null);
});
test('Trap: a price that belongs only to a size outside 8-12 is not used', () => {
  const r = parseShopProduct(fixture('dtlr-p6000-size-13-only.json'), shoe('CD6404-026'), 'dtlr', 'u');
  assert.equal(r.status, 'sold_out');
  assert.equal(r.price, null);
  assert.deepEqual(r.otherSizesIn, ['13']);
  assert.equal(r.otherSizesPrice, 69.98);
});
test('Over 70% off is flagged for checking', () => {
  const p = copy(fixture('shoepalace-panda-dunk.json'));
  for (const v of p.variants) v.price = 500;
  assert.deepEqual(parseShopProduct(p, shoe('DD1391-100'), 'shoepalace', 'u').flags, ['over_70_percent_off']);
});
test('Coupons in the tags are saved', () => {
  assert.deepEqual(couponOf(['MEN', 'Coupon_30% Off', 'Code_FLASH30']), { offers: ['30% Off'], codes: ['FLASH30'] });
  assert.equal(couponOf(['MEN']), undefined);
  const p = copy(fixture('shoepalace-panda-dunk.json'));
  p.tags.push('Coupon_30% Off', 'Code_FLASH30');
  const r = parseShopProduct(p, shoe('DD1391-100'), 'shoepalace', 'u');
  assert.deepEqual(r.coupon.codes, ['FLASH30']);
  assert.equal(r.price, 99.98); // the coupon is noted, the shelf price is not changed
});
test('Only the exact adult style code is accepted', () => {
  const ok = (p) => hasExactCode({ handle: '', title: '', tags: [], body: '', ...p }, 'CN0149-100');
  assert.ok(ok({ handle: 'nike-p-6000-mf-white-cn0149-100' }));
  assert.ok(ok({ tags: ['stylenumber_CN0149-100'] }));
  assert.ok(ok({ body: 'Style: CN0149-100.' }));
  assert.ok(!ok({ handle: 'nike-p-6000-cn0149-1001' }));
  assert.ok(!ok({ tags: ['stylenumber_CN0149-100/GS'] }));
  assert.ok(!ok({ title: 'Nike P-6000 Grade-School', tags: ['stylenumber_CN0149-100'] }));
  assert.ok(!ok({ handle: 'nike-p-6000-cn0149-001' }));
});
test('Family lists: a sold-out colour carries no price', () => {
  const item = collectionItem({ title: 'V5 RNR Mens', tags: ['Department_Men', 'STYLE_HJ5228-009'], variants: [{ available: false, price: '5.00', compare_at_price: '95.00' }] });
  assert.deepEqual([item.code, item.price, item.inStock], ['HJ5228-009', null, 0]);
});

const fakeVisitor = (answers) => ({ asked: [], async get(path) { this.asked.push(path); return answers(path); } });
const job = (over) => ({ shoes: [shoe('DD1391-100')], families: [], handles: {}, ...over });
const found = { kind: 'ok', text: JSON.stringify({ resources: { results: { products: [{ handle: 'nike-dd1391-100-x', title: 'Dunk', tags: ['DD1391-100'], body: '' }] } } }) };

test('An old saved address that is gone is searched for again and the new one is kept', async () => {
  const v = fakeVisitor((p) => p.includes('old-one') ? { kind: 'not_found' } : p.startsWith('/search') ? found : { kind: 'ok', text: JSON.stringify(fixture('shoepalace-panda-dunk.json')) });
  const out = await readShopifyStore(storeById('shoepalace'), v, job({ handles: { 'DD1391-100': 'old-one' } }));
  assert.equal(out.readings[0].status, 'in_stock');
  assert.equal(out.handles['DD1391-100'], 'nike-dd1391-100-x');
});
test('Refused is "blocked"; found nowhere is "not_listed"; a broken search is "error"', async () => {
  const status = async (answer) => (await readShopifyStore(storeById('dtlr'), fakeVisitor(() => answer), job())).readings[0].status;
  assert.equal(await status({ kind: 'blocked', reason: 'no' }), 'blocked');
  assert.equal(await status({ kind: 'ok', text: '{"resources":{"results":{"products":[]}}}' }), 'not_listed');
  assert.equal(await status({ kind: 'ok', text: '<html>' }), 'error');
});

test('DTLR: the release date in its tags is a US Eastern date', () => {
  const { tags } = fixture('dtlr-extra-royal-search.json');
  assert.equal(releaseDateOf(tags), '2026-10-10');
  assert.equal(releaseDateOf(['MEN', 'releasedatetime_']), undefined);
});
