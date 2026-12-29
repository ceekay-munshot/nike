import test from 'node:test';
import assert from 'node:assert/strict';
import { readCopy, SlowVisitor } from '../scripts/past-prices.mjs';
import { inspect } from '../scripts/difficult-stores.mjs';
import { fixture, nikePage } from './helpers.mjs';

test('Old copies: a best-seller page gives positions, an unknown page gives nothing', () => {
  const html = nikePage({ initialState: { Wall: fixture('nike-best.json') } });
  const c = readCopy({ store: 'nike', best: true }, html);
  assert.equal(c.positions.af1.position, 7);
  assert.equal(c.positions.samba, undefined); // Nike.com does not sell rivals
  assert.equal(readCopy({ store: 'nike', best: true }, '<html></html>'), null);
});
test('Old copies: family prices, and no sizes', () => {
  const html = nikePage({ initialState: { Wall: fixture('nike-best.json') } });
  const c = readCopy({ store: 'nike', families: ['af1'] }, html);
  assert.ok(c.families.af1.listed > 0);
  assert.equal(JSON.stringify(c).includes('size'), false);
});
test('Difficult stores: the style code must be on the page, not only in its address', () => {
  const page = (body) => `<html><link href="/prod1/HJ5228/001">${body}</html>`;
  assert.equal(inspect(page('<p>Nike V5 RNR</p>'), 'HJ5228-001').styleCodeReadable, false);
  const ok = inspect(page('<p>Black - HJ5228 001</p><p>$76.00</p><button aria-label="Size 9.5" disabled>'), 'HJ5228-001');
  assert.deepEqual([ok.styleCodeReadable, ok.priceTextSeen, ok.sizesSeen, ok.sizesOff], [true, ['$76.00'], ['9.5'], ['9.5']]);
});
test('Difficult stores: sizes and colours come from the page\'s own product data', () => {
  const ld = JSON.stringify({ hasVariant: [{ sku: '1', color: 'White/White', size: 'M8.0/W9.5', offers: { price: '114.99', priceCurrency: 'USD', availability: 'https://schema.org/InStock' } }] });
  const r = inspect(`<script type="application/ld+json">${ld}</script>`, 'CW2288-111');
  assert.deepEqual(r.variants[0], { sku: '1', mpn: undefined, colour: 'White/White', size: 'M8.0/W9.5', price: 114.99, availability: 'InStock' });
  assert.equal(r.styleCodeReadable, false);
});
test('Old copies: a full minute between requests, "retry after" is obeyed, and the first refusal ends it', async () => {
  let now = 0; const waits = [];
  const answers = [[200, null], [503, '120'], [200, null], [429, '5'], [200, null]];
  let i = 0;
  const v = new SlowVisitor({ most: 44, gapMs: 60000, minutes: 60, clock: () => now, wait: async (ms) => { waits.push(ms); now += ms; }, fetchImpl: async () => { const [status, retry] = answers[i++]; return { status, text: async () => 'x', headers: { get: () => retry } }; } });
  const kinds = [];
  for (let n = 0; n < 5; n++) kinds.push((await v.get('u')).kind);
  assert.deepEqual(kinds, ['ok', 'error', 'ok', 'refused', 'stopped']);
  assert.deepEqual(waits, [60000, 120000, 60000]);
  assert.equal(v.used, 4);
});
test('Old copies: never more requests than allowed', async () => {
  const v = new SlowVisitor({ most: 2, gapMs: 0, fetchImpl: async () => ({ status: 200, text: async () => '', headers: { get: () => null } }) });
  assert.deepEqual([(await v.get('u')).kind, (await v.get('u')).kind, (await v.get('u')).kind], ['ok', 'ok', 'stopped']);
});
