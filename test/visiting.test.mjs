import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRobots, isAllowed } from '../scripts/lib/robots.mjs';
import { judge, Visitor } from '../scripts/lib/visit.mjs';
import { familyOf, FAMILY_SOURCES } from '../config/families.mjs';
import { isMens, pickFamily } from '../scripts/lib/family-list.mjs';
import { storeById } from '../config/stores.mjs';
import { CONFIG, plainSize, mensSizeFromLabel } from '../scripts/lib/sizes.mjs';
import { fixture } from './helpers.mjs';

test('Every page we plan to visit is allowed by the real robots.txt files', () => {
  const nike = parseRobots(fixture('robots-nike.txt'));
  for (const w of FAMILY_SOURCES.nike.walls) assert.ok(isAllowed(nike, `https://www.nike.com${w.path}`), w.path);
  assert.ok(isAllowed(nike, 'https://www.nike.com/w/mens-best-shoes-76m50znik1zy7ok'));
  assert.ok(isAllowed(nike, 'https://www.nike.com/t/x/CW2288-111'));
  assert.ok(!isAllowed(nike, 'https://www.nike.com/w/a-1z2z3z4z5z'));
  const fl = parseRobots(fixture('robots-footlocker.txt'));
  assert.ok(isAllowed(fl, 'https://www.footlocker.com/product/~/W2288111.html'));
  assert.ok(isAllowed(fl, 'https://www.footlocker.com/category/mens/shoes/best.html'));
  assert.ok(!isAllowed(fl, 'https://www.footlocker.com/category/mens/shoes/best.html?currentPage=1'), 'further pages are off limits');
  const sp = parseRobots(fixture('robots-shoepalace.txt'));
  assert.ok(isAllowed(sp, 'https://www.shoepalace.com/search/suggest.json?q=X&resources[type]=product'));
  assert.ok(isAllowed(sp, 'https://www.shoepalace.com/collections/nike-v5-rnr/products.json?limit=250&page=1'));
  assert.ok(!isAllowed(sp, 'https://www.shoepalace.com/cart.js'));
});
test('Refusals, missing pages and faults are told apart', () => {
  assert.equal(judge(403, '').kind, 'blocked');
  assert.equal(judge(429, '').kind, 'blocked');
  assert.equal(judge(200, '<h1>Access Denied</h1>').kind, 'blocked');
  assert.equal(judge(404, '').kind, 'not_found');
  assert.equal(judge(500, '').kind, 'error');
  assert.equal(judge(200, 'hello').kind, 'ok');
});
test('A page that robots.txt forbids is never opened, and we stop after three refusals', async () => {
  const asked = [];
  const fetchImpl = async (url) => { asked.push(url); return url.endsWith('robots.txt') ? new Response('User-agent: *\nDisallow: /secret') : new Response('', { status: 403 }); };
  const v = new Visitor(storeById('dtlr'), { delayMs: 0, fetchImpl });
  assert.equal((await v.get('/secret/x')).kind, 'error');
  for (let i = 0; i < 5; i++) assert.equal((await v.get(`/p/${i}`)).kind, 'blocked');
  assert.equal(asked.filter((u) => u.includes('/p/')).length, 3);
  assert.equal(asked.some((u) => u.includes('/secret')), false);
});
test('Sizes', () => {
  assert.deepEqual(['08.0', '10.5', '12', '7C', '13.0', ''].map(plainSize), ['8', '10.5', '12', null, '13', null]);
  assert.deepEqual(['W9.5 / M8.0', 'M 10.5 / W 12', 'M12.0', 'W 8'].map(mensSizeFromLabel), ['8', '10.5', '12', null]);
});
test('Shoes land in the right family', () => {
  const id = (t) => familyOf(t)?.id ?? null;
  assert.equal(id("Nike Air Force 1 '07"), 'af1');
  assert.equal(id('Nike Lunar Force 1'), null);
  assert.equal(id('Jordan AJ 1 Low - Men\'s'), 'aj1low');
  assert.equal(id('Air Jordan 1 Retro Low OG "Garden"'), 'aj1low');
  assert.equal(id('Jordan Retro 1 High OG - Men\'s'), 'aj1high');
  assert.equal(id('Air Jordan 1 Mid SE'), 'aj1mid');
  assert.equal(id('Air Jordan 1 Low G'), null); // golf
  assert.equal(id('Jordan 1 Low TD'), null); // football cleat
  assert.equal(id('Air Jordan 10 Retro Low'), null);
  assert.equal(id('Air Jordan 11 Retro Low'), null);
  assert.equal(id('Nike Dunk Low Unlocked By You'), null);
  assert.equal(id('adidas Samba Jane'), null);
  assert.equal(id('New Balance 1906L'), null);
});
test('Only men\'s and unisex adult shoes are counted', () => {
  assert.ok(isMens({ brand: 'Nike', who: "Men's Shoes" }));
  assert.ok(isMens({ brand: 'Nike', who: 'Shoes' }));
  assert.ok(!isMens({ brand: 'Nike', who: "Women's Shoes" }));
  assert.ok(!isMens({ brand: 'Nike', who: "Boys' Grade School" }));
  assert.ok(isMens({ brand: 'New Balance', code: 'MR530SG', who: "Women's" }));
  assert.ok(!isMens({ brand: 'New Balance', code: 'CW527988', who: "Women's" }));
  assert.equal(pickFamily('v5rnr', [{ code: 'A', title: 'V5 RNR', who: 'men' }, { code: 'A', title: 'V5 RNR', who: 'men' }]).length, 1);
});
test('The shoe list is complete and unchanged', () => {
  assert.equal(CONFIG.shoes.length, 20);
  assert.equal(new Set(CONFIG.shoes.map((s) => s.code)).size, 20);
  assert.equal(CONFIG.sizes.length, 9);
  assert.equal(CONFIG.shoes.reduce((a, s) => a + s.originalPrice, 0), 2290);
});
