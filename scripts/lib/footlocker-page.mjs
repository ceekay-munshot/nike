// Foot Locker and Champs use the same page format, so they share this reader.
import { jsonAfter } from './embedded-json.mjs';
import { plainSize, mensSizeFromLabel } from './sizes.mjs';
import { plainReading, shelfReading } from './reading.mjs';
import { pickFamily, familyResult } from './family-list.mjs';
import { saveProof } from './proof.mjs';
import { FAMILY_SOURCES } from '../../config/families.mjs';

export const readState = (html) => jsonAfter(html, 'STATE_FROM_SERVER:');

/** Men's size of one size line. dualSize is best; a bare size is only trusted on a men's shoe. */
export function mensSize(line, isWomens) {
  return mensSizeFromLabel(line.dualSize) || (isWomens ? null : plainSize(line.size));
}

/** Reads one shoe out of the page data. Returns { reading, details }. */
export function parseProduct(state, shoe, store, url) {
  const box = state?.api?.productDetails?.getDetails;
  if (!box) return { reading: plainReading(shoe, store, 'error', { url, reason: 'The page layout changed: the product data block is missing.' }) };
  const d = box.data;
  if (!d) {
    const gone = box.statusCode === 404 || box.errors?.some((e) => e.code === 404);
    return { reading: plainReading(shoe, store, gone ? 'not_listed' : 'error', { url, reason: gone ? 'The store has no page for this shoe.' : 'The store could not load its product data.' }) };
  }
  const codes = (d.style?.vendorAttributes?.supplierSkus || []).map((c) => c.toUpperCase());
  if (!codes.includes(shoe.code)) return { reading: plainReading(shoe, store, 'error', { url, reason: `Wrong shoe: the page shows ${codes.join(', ') || 'no style code'} instead of ${shoe.code}.` }) };
  const isWomens = !(d.model?.genders || []).some((g) => /^men/i.test(g));
  const sizes = (d.sizes || []).map((s) => {
    const live = s.active === true && s.inventory?.inventoryAvailableForShip === true;
    // Trap: dead sizes keep old prices, so a price is only passed on for a live size.
    return { size: mensSize(s, isWomens), inStock: live, price: live ? s.price?.salePrice : null, shops: live ? (s.inventory.inventoryAvailableLocations || []).length : null };
  }).filter((s) => s.size);
  const firstLive = (d.sizes || []).find((s) => s.active === true && s.inventory?.inventoryAvailableForShip === true);
  const reviews = Number(d.reviews?.totalReviews);
  const reading = shelfReading(shoe, store, {
    url, sizes,
    extra: {
      storeListPrice: firstLive?.price?.listPrice, colour: d.style?.color,
      noCouponsAllowed: d.style?.flagsAndRestrictions?.excludedFromDiscount,
      reviews: Number.isFinite(reviews) ? reviews : undefined,
      listedAsWomens: isWomens || undefined,
      image: d.style?.imageUrl?.base,
    },
  });
  return { reading, details: d };
}

/** All colours of the model, from the product page. Only live sizes count, and only their prices. */
export function parseVariants(details) {
  const byCode = new Map();
  for (const v of details?.styleVariants || []) {
    const it = byCode.get(v.sku) || byCode.set(v.sku, { code: v.sku, title: v.style || details.model?.name || '', who: (details.model?.genders || []).join(' '), price: null, original: null, inStock: 0 }).get(v.sku);
    if (v.active !== true) continue;
    it.inStock = 1;
    if (it.price === null || v.price?.salePrice < it.price) Object.assign(it, { price: v.price?.salePrice ?? null, original: v.price?.listPrice ?? null });
  }
  return [...byCode.values()].filter((it) => it.inStock);
}

/** Products on the first page of a category or best-seller page. */
export function parseCategory(state) {
  const s = state?.search;
  if (!Array.isArray(s?.products) || !s.products.length) return null;
  return {
    items: s.products.map((p) => ({ code: p.sku, title: p.name || '', who: (p.name || '').split(' - ').slice(1).join(' '), price: p.price?.value ?? null, original: p.originalPrice?.value ?? null, inStock: 1, justIn: p.isNewProduct ? 1 : 0 })),
    total: s.pagination?.totalResults ?? null, pages: s.pagination?.totalPages ?? null,
  };
}

const trimSize = (s) => ({ size: s.size, dualSize: s.dualSize, active: s.active, price: { listPrice: s.price?.listPrice, salePrice: s.price?.salePrice }, inventory: { inventoryAvailableForShip: s.inventory?.inventoryAvailableForShip, shops: s.inventory?.inventoryAvailableLocations?.length } });
export const trimProduct = (d) => d && ({ model: { name: d.model?.name, genders: d.model?.genders }, style: { sku: d.style?.sku, color: d.style?.color, vendorAttributes: d.style?.vendorAttributes, flagsAndRestrictions: d.style?.flagsAndRestrictions }, reviews: d.reviews, sizes: (d.sizes || []).map(trimSize), styleVariants: (d.styleVariants || []).map((v) => ({ sku: v.sku, style: v.style, color: v.color, size: v.size, active: v.active, price: { listPrice: v.price?.listPrice, salePrice: v.price?.salePrice } })) });

/** The whole visit to one of the two stores. */
export async function readFootLockerStyleStore(store, visitor, job) {
  const out = { readings: [], families: [], rankings: null };
  const variants = new Map();
  const visit = async (shoe) => {
    const path = `/product/~/${shoe.footLockerSku}.html`;
    const res = await visitor.get(path);
    const url = store.origin + path;
    if (res.kind === 'blocked' || res.kind === 'error') return { reading: plainReading(shoe, store.id, res.kind, { url, reason: res.reason }) };
    const state = readState(res.text);
    if (res.kind === 'not_found' && !state) return { reading: plainReading(shoe, store.id, 'not_listed', { url, reason: 'The store has no page for this shoe.' }) };
    const got = parseProduct(state, shoe, store.id, url);
    saveProof(store.id, shoe.code, trimProduct(got.details) || { status: state?.api?.productDetails?.getDetails?.status, errors: state?.api?.productDetails?.getDetails?.errors });
    return got;
  };
  const sources = FAMILY_SOURCES[store.id];
  const familyShoes = job.allShoes.filter((s) => job.families.includes(s.family));
  for (const shoe of job.allShoes.filter((s) => job.shoes.includes(s) || familyShoes.includes(s))) {
    const { reading, details } = await visit(shoe);
    if (job.shoes.includes(shoe)) out.readings.push(reading);
    const box = variants.get(shoe.family) || variants.set(shoe.family, { items: [], problem: null }).get(shoe.family);
    if (details) box.items.push(...parseVariants(details));
    else if (reading.status !== 'not_listed') box.problem = reading.reason;
  }
  const pages = new Map();
  const open = async (path) => {
    if (pages.has(path)) return pages.get(path);
    const res = await visitor.get(`/category/${path}.html`);
    const list = res.kind === 'ok' ? parseCategory(readState(res.text)) : null;
    if (list) saveProof(store.id, `category-${path}`, list);
    pages.set(path, list || { problem: res.kind === 'blocked' ? 'blocked' : 'error', reason: res.reason || 'The family page opened but showed no products.' });
    return pages.get(path);
  };
  for (const family of job.families) {
    const paths = sources[family];
    const lists = [];
    for (const path of paths) lists.push(await open(path));
    const box = variants.get(family) || { items: [], problem: null };
    const own = familyShoes.find((s) => s.family === family);
    const url = paths.length ? `${store.origin}/category/${paths[0]}.html` : `${store.origin}/product/~/${own?.footLockerSku}.html`;
    const bad = lists.find((l) => l.problem);
    if (bad || box.problem) {
      out.families.push(familyResult(family, store.id, bad?.problem || 'error', { url, reason: bad?.reason || box.problem }));
      continue;
    }
    const cut = lists.find((l) => l.pages > 1);
    const listed = lists.flatMap((l) => l.items);
    const justIn = new Map(listed.map((i) => [i.code, i.justIn]));
    out.families.push(familyResult(family, store.id, 'ok', {
      url, partial: !paths.length || !!cut,
      partialNote: !paths.length ? "This store has no page for the family. We count the colours linked from our own shoes' pages." : cut ? `First page only (${cut.items.length} of ${cut.total} products). The store asks visitors not to open further pages.` : undefined,
      colours: pickFamily(family, [...box.items, ...listed]).map((c) => ({ ...c, justIn: justIn.get(c.code) ?? c.justIn })),
    }));
  }
  return out;
}
