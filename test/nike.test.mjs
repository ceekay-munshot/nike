import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProducts, parseAvailability, parseShoe, compareButtons, parseWall, groupColours } from '../scripts/stores/nike.mjs';
import { rankList } from '../scripts/lib/rankings.mjs';
import { fixture, shoe, nikePage } from './helpers.mjs';

const af1 = () => ({ page: parseProducts(nikePage(fixture('nike-af1-page.json'))), stock: parseAvailability(fixture('nike-af1-stock.json')) });

test('Nike: price, tags and real stock are read together', () => {
  const { page, stock } = af1();
  const r = parseShoe(shoe('FJ4146-002'), page.products.get('FJ4146-002'), stock, { url: 'u' });
  assert.equal(r.price, 79.97);
  assert.equal(r.discount, 0.3046);
  assert.deepEqual(r.sizesOut, ['8', '8.5']);
  assert.equal(r.sizesIn.length, 7);
  assert.equal(r.stockLevels['9'], 'HIGH');
  assert.deepEqual(r.nikeTags, ['BEST_SELLER']);
  assert.equal(r.listedByNike, '2026-09-20');
});
test('Trap: sizes[].status says ACTIVE on a sold-out shoe and must be ignored', () => {
  const { page, stock } = af1();
  const soldOut = page.products.get('IM5750-100');
  assert.ok(soldOut.sizes.length > 0 && soldOut.sizes.every((s) => s.status === 'ACTIVE'));
  const r = parseShoe({ ...shoe('FJ4146-002'), code: 'IM5750-100' }, soldOut, stock, { url: 'u' });
  assert.equal(r.status, 'sold_out');
  assert.equal(r.price, null);
});
test('If the stock answer does not arrive, it is an error, never sold out', () => {
  const { page } = af1();
  assert.equal(parseShoe(shoe('FJ4146-002'), page.products.get('FJ4146-002'), new Map(), { url: 'u' }).status, 'error');
});
test('A page that does not exist is "not_listed"', () => {
  assert.equal(parseShoe(shoe('DD1391-100'), null, null, { url: 'u' }).status, 'not_listed');
});
test('Mixed family pages (labels Adults, Big Kids...) are read, using the men\'s size', () => {
  const page = parseProducts(nikePage(fixture('nike-aj1-page.json')));
  const r = parseShoe(shoe('553558-047'), page.products.get('553558-047'), parseAvailability(fixture('nike-aj1-stock.json')), { url: 'u' });
  assert.equal(r.price, 76.97);
  assert.deepEqual(r.sizesOut, ['11.5']);
  assert.equal(r.sizesIn.length, 8);
});
test('Wide fits do not overwrite the normal size', () => {
  const s = (g, ok) => ({ productCode: 'X', label: '9', localizedLabel: 'M 9 / W 10.5', groupingLabel: g, availability: { isAvailable: ok, ship: ok ? 'HIGH' : 'OOS' } });
  assert.deepEqual(parseAvailability({ sizes: [s('Regular', false), s('Extra Wide', true)] }).get('X').map((x) => x.inStock), [false]);
});
test('Cross-check with the greyed-out size buttons', () => {
  const sizes = [{ size: '8', inStock: false }, { size: '9', inStock: true }];
  assert.equal(compareButtons(sizes, [{ label: 'M 8 / W 9.5', grey: true }, { label: 'M 9 / W 10.5', grey: false }]), 'matches');
  assert.equal(compareButtons(sizes, [{ label: 'M 8 / W 9.5', grey: false }, { label: 'M 9 / W 10.5', grey: false }]), 'differs: 8');
  assert.equal(compareButtons(sizes, []), 'not_checked');
});
test('Family colours use real stock, so a sold-out colour is known', () => {
  const { page, stock } = af1();
  assert.equal(groupColours(page.products, stock).find((c) => c.code === 'IM5750-100').inStock, 0);
});
test('Best-seller page: custom shoes are skipped, positions kept, absent is null', () => {
  const rows = parseWall(fixture('nike-best.json').productGroupings);
  const ranks = rankList(rows);
  assert.equal(rows.length, 24);
  assert.equal(ranks.af1.position, 7);
  assert.equal(ranks.v5rnr.position, 11);
  assert.equal(ranks.p6000.position, 19);
  assert.equal(ranks.aj1low.position, 24);
  assert.match(ranks.aj1low.who, /Women/);
  assert.equal(ranks.aj1high.position, null);
  assert.equal(parseWall([{ products: [{ productCode: '2163524019', copy: { title: 'Nike Dunk Low Unlocked By You' }, featuredAttributes: ['CUSTOMIZED'] }] }])[0].length, 0);
});

test('Nike says for each exact colour whether codes are left out', () => {
  const product = fixture('nike-extra-royal-product.json');
  const stock = new Map([['IQ5495-005', [{ size: '10', inStock: true }]]]);
  const extra = { ...shoe('553558-047'), code: 'IQ5495-005', originalPrice: 185 };
  assert.equal(parseShoe(extra, product, stock, { url: 'u' }).noCouponsAllowed, false);
  assert.equal(parseShoe(extra, { ...product, isPromoExclusion: true }, stock, { url: 'u' }).noCouponsAllowed, true);
  assert.equal(parseShoe(extra, { ...product, isPromoExclusion: undefined }, stock, { url: 'u' }).noCouponsAllowed, undefined, 'nothing on the page = not shown by the store');
});
