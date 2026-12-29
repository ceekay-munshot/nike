// Shoe Palace and DTLR use the same shop software, so they share this reader.
import { plainSize, mensSizeFromLabel } from './sizes.mjs';
import { plainReading, shelfReading } from './reading.mjs';
import { pickFamily, familyResult } from './family-list.mjs';
import { saveProof } from './proof.mjs';
import { easternDate } from './dates.mjs';
import { FAMILY_SOURCES } from '../../config/families.mjs';

const KIDS = /grade[- ]school|pre-?school|toddler|infant|kids|\/GS\b|\/PS\b|\/TD\b/i;
const tagsOf = (p) => (Array.isArray(p.tags) ? p.tags : String(p.tags || '').split(',').map((t) => t.trim()));

/** The exact style code must be in the handle, the tags or the text, and it must be the adult shoe. */
export function hasExactCode(product, code) {
  const tags = tagsOf(product);
  if (KIDS.test(product.title || '') || tags.some((t) => /^(Department_Kids|gender_(boys|girls|kids))$/i.test(t))) return false;
  // Not followed by another letter, digit or "/GS", so CN0149-100 never matches CN0149-1001 or CN0149-100/GS.
  const exact = new RegExp(`(^|[^a-z0-9])${code.replace(/[^a-z0-9]/gi, '\\$&')}(?![a-z0-9/])`, 'i');
  return [product.handle || '', ...tags, product.body || product.description || ''].some((t) => exact.test(t));
}

export const styleCodeOf = (product) => {
  const tag = tagsOf(product).map((t) => t.match(/^(?:STYLE|stylenumber)_(.+)$/)?.[1]).find((c) => c && /\d/.test(c) && !/\s/.test(c));
  return tag ? tag.replace(/[?\s]+$/, '').toUpperCase() : null;
};

/** "30% Off" and "FLASH30" out of tags such as "Coupon_30% Off" and "Code_FLASH30". */
export function couponOf(tags) {
  const offers = tags.map((t) => t.match(/^Coupon_(.+)$/i)?.[1]).filter(Boolean);
  const codes = tags.map((t) => t.match(/^Code_(.+)$/i)?.[1]).filter(Boolean);
  return offers.length || codes.length ? { offers, codes } : undefined;
}

/** DTLR writes the release moment in seconds: "releasedatetime_1791630000". */
export const releaseDateOf = (tags) => { const s = Number(tags.map((t) => t.match(/^releasedatetime_(\d{9,10})$/)?.[1]).find(Boolean)); return s ? easternDate(s * 1000) : undefined; };

export function parseShopProduct(product, shoe, store, url) {
  if (!hasExactCode(product, shoe.code)) return plainReading(shoe, store, 'error', { url, reason: `Wrong shoe: ${shoe.code} is not on this page any more.` });
  const tags = tagsOf(product);
  const sizeSlot = Math.max(0, (product.options || []).findIndex((o) => /size/i.test(o.name || o)));
  const sizes = (product.variants || []).map((v) => {
    const label = v[`option${sizeSlot + 1}`] ?? v.title;
    const inStock = v.available === true;
    // Trap: sold-out shoes can show junk prices such as $5, so a price is only passed on for a size in stock.
    return { size: mensSizeFromLabel(label) || plainSize(label), inStock, price: inStock ? Math.round(Number(v.price)) / 100 : null };
  }).filter((s) => s.size);
  const live = (product.variants || []).find((v) => v.available === true);
  return shelfReading(shoe, store, {
    url, sizes,
    extra: {
      storeListPrice: live?.compare_at_price ? live.compare_at_price / 100 : undefined,
      coupon: couponOf(tags),
      noCouponsAllowed: tags.includes('promoexclude_true') ? true : tags.includes('promoexclude_false') ? false : undefined,
      storeReleaseDate: releaseDateOf(tags),
      storeTags: tags.filter((t) => /^(sale_true|clearance_true|Attribute_Sale|Attribute_Clearance)$/i.test(t)),
      uploadedByStore: product.published_at ? String(product.published_at).slice(0, 10) : undefined,
      image: product.featured_image ? String(product.featured_image).replace(/^\/\//, 'https://') : undefined,
    },
  });
}

/** One product out of a public collection list. Sold-out colours are listed, but their price is not used. */
export function collectionItem(p) {
  const tags = tagsOf(p);
  const live = (p.variants || []).filter((v) => v.available);
  const price = live.length ? Math.min(...live.map((v) => Number(v.price))) : null;
  const compare = live.length ? Number(live[0].compare_at_price) : 0;
  const who = tags.map((t) => t.match(/^(?:Department|gender)_(.+)$/i)?.[1]).filter((t) => t && !/footwear/i.test(t)).join(' ') + (KIDS.test(p.title) ? ' kids' : '');
  return { code: styleCodeOf(p), title: p.title || '', who, price, original: price === null ? null : Math.max(compare || 0, price), inStock: live.length ? 1 : 0 };
}

export async function readShopifyStore(store, visitor, job) {
  const out = { readings: [], families: [], rankings: null, handles: {} };
  const asJson = (text) => { try { return JSON.parse(text); } catch { return null; } };

  const search = async (shoe) => {
    const res = await visitor.get(`/search/suggest.json?q=${encodeURIComponent(shoe.code)}&resources[type]=product`);
    if (res.kind !== 'ok') return { problem: res };
    const list = asJson(res.text)?.resources?.results?.products;
    if (!Array.isArray(list)) return { problem: { kind: 'error', reason: "The store's search answered in a form we do not know." } };
    return { handle: list.find((p) => hasExactCode(p, shoe.code))?.handle || null };
  };

  const visit = async (shoe) => {
    let handle = job.handles[shoe.code];
    for (let round = 0; round < 2; round++) {
      if (!handle) {
        const found = await search(shoe);
        const url = `${store.origin}/search?q=${shoe.code}`;
        if (found.problem) return plainReading(shoe, store.id, found.problem.kind === 'blocked' ? 'blocked' : 'error', { url, reason: found.problem.reason });
        if (!found.handle) return plainReading(shoe, store.id, 'not_listed', { url, reason: "The store's own search does not find this style code." });
        handle = found.handle;
        round = 1;
      }
      const url = `${store.origin}/products/${handle}`;
      const res = await visitor.get(`/products/${handle}.js`);
      if (res.kind === 'not_found' && round === 0) { handle = null; continue; }
      if (res.kind === 'not_found') return plainReading(shoe, store.id, 'not_listed', { url, reason: 'The store has no page for this shoe.' });
      if (res.kind !== 'ok') return plainReading(shoe, store.id, res.kind, { url, reason: res.reason });
      const product = asJson(res.text);
      if (!product?.variants) return plainReading(shoe, store.id, 'error', { url, reason: 'The product data could not be read.' });
      saveProof(store.id, shoe.code, { handle: product.handle, title: product.title, tags: product.tags, published_at: product.published_at, options: product.options, variants: product.variants.map((v) => ({ option1: v.option1, option2: v.option2, option3: v.option3, available: v.available, price: v.price, compare_at_price: v.compare_at_price })) });
      const reading = parseShopProduct(product, shoe, store.id, url);
      if (reading.status === 'error' && round === 0 && /^Wrong shoe/.test(reading.reason)) { handle = null; continue; }
      if (reading.status !== 'error') out.handles[shoe.code] = handle;
      return reading;
    }
  };
  for (const shoe of job.shoes) out.readings.push(await visit(shoe));

  const lists = new Map();
  const wholeCollection = async (name) => {
    if (lists.has(name)) return lists.get(name);
    const items = [];
    let result = { items };
    for (let page = 1; page <= 8; page++) {
      const res = await visitor.get(`/collections/${name}/products.json?limit=250&page=${page}`);
      const products = res.kind === 'ok' ? asJson(res.text)?.products : null;
      if (!products) { result = { problem: res.kind === 'blocked' ? 'blocked' : 'error', reason: res.reason || 'The collection could not be read.' }; break; }
      items.push(...products.map(collectionItem));
      if (products.length < 250) break;
      if (page === 8) result.partial = true;
    }
    if (result.items && !items.length) result = { problem: 'error', reason: 'The collection is empty or has been removed.' };
    if (result.items) saveProof(store.id, `collection-${name}`, items);
    lists.set(name, result);
    return result;
  };
  for (const family of job.families) {
    const names = FAMILY_SOURCES[store.id][family];
    const got = [];
    for (const n of names) got.push(await wholeCollection(n));
    const bad = got.find((g) => g.problem);
    const url = `${store.origin}/collections/${names[0]}`;
    out.families.push(bad
      ? familyResult(family, store.id, bad.problem, { url, reason: bad.reason })
      : familyResult(family, store.id, 'ok', { url, partial: got.some((g) => g.partial), colours: pickFamily(family, got.flatMap((g) => g.items)) }));
  }
  return out;
}
