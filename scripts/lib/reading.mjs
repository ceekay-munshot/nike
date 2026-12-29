import { SIZES } from './sizes.mjs';

/**
 * Raise this number whenever a reader's idea of "in stock" or "price" changes.
 * Readings made under different rules are never compared, so a rule change cannot look like a restock.
 * 2 = Foot Locker and Champs sizes must be shippable to the US mainland.
 */
export const RULES = 2;

/**
 * Facts that do not touch stock or price: the store's release date and "codes allowed". Raise a store's number when its reader
 * learns a new one. A catch-up run then adds only these facts to a good reading of today: price, sizes and time stay as they were.
 */
export const FACTS = { nike: 2, footlocker: 2, champs: 2, shoepalace: 1, dtlr: 2 };
export const FACT_FIELDS = ['noCouponsAllowed', 'storeReleaseDate'];

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length)));
const bySize = (a, b) => Number(a) - Number(b);
export const isShelf = (r) => !!r && ['in_stock', 'sold_out'].includes(r.status);
export const missesFacts = (r, store) => isShelf(r) && (r.facts || 1) < (FACTS[store] || 1);
export const isGood = (r) => !!r && ['in_stock', 'sold_out', 'not_listed'].includes(r.status);

/** A reading that did not work, or a clean "this store does not list it". */
export const plainReading = (shoe, store, status, { url, reason, readAt = new Date().toISOString() } = {}) => clean({ code: shoe.code, store, status, readAt, url, reason, rules: RULES });

/**
 * A normal reading.
 * sizes: [{ size: "8", inStock: true, price: 115, level?: "HIGH", shops?: 12 }] in men's US sizes.
 * The price is only ever taken from a size of ours (8-12) that is in stock.
 */
export function shelfReading(shoe, store, { url, readAt = new Date().toISOString(), sizes, extra = {} }) {
  if (!sizes.length) return plainReading(shoe, store, 'error', { url, readAt, reason: 'The page opened but showed no sizes.' });
  const merged = new Map();
  for (const s of sizes) {
    const old = merged.get(s.size);
    if (!old || (s.inStock && !old.inStock)) merged.set(s.size, s);
  }
  const all = [...merged.values()].filter((s) => s.size);
  const ours = all.filter((s) => SIZES.includes(s.size));
  const inStock = ours.filter((s) => s.inStock).sort((a, b) => bySize(a.size, b.size));
  const others = all.filter((s) => s.inStock && !SIZES.includes(s.size)).sort((a, b) => bySize(a.size, b.size));
  const prices = [...new Set(inStock.map((s) => s.price))].sort((a, b) => a - b);
  if (inStock.length && !prices.every((p) => Number.isFinite(p) && p > 0)) return plainReading(shoe, store, 'error', { url, readAt, reason: 'Sizes are in stock but the price could not be read.' });
  const price = prices.length ? prices[0] : null;
  const discount = price === null ? null : Math.round(((shoe.originalPrice - price) / shoe.originalPrice) * 10000) / 10000;
  const pick = (key) => {
    const pairs = inStock.filter((s) => s[key] !== undefined && s[key] !== null).map((s) => [s.size, s[key]]);
    return pairs.length ? Object.fromEntries(pairs) : undefined;
  };
  return {
    code: shoe.code, store, status: inStock.length ? 'in_stock' : 'sold_out', readAt, url, rules: RULES,
    price, discount,
    sizesIn: inStock.map((s) => s.size),
    sizesOut: ours.filter((s) => !s.inStock).map((s) => s.size).sort(bySize),
    ...clean({
      facts: FACTS[store] > 1 ? FACTS[store] : undefined,
      highestPrice: prices.length > 1 ? prices.at(-1) : undefined,
      stockLevels: pick('level'), shopsHolding: pick('shops'),
      otherSizesIn: others.map((s) => s.size),
      otherSizesPrice: !inStock.length && others.length && others[0].price > 0 ? others[0].price : undefined,
      flags: [discount > 0.7 && 'over_70_percent_off', prices.length > 1 && 'sizes_have_different_prices', ...(extra.flags || [])].filter(Boolean),
      ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'flags')),
    }),
  };
}

/** Same facts? Used so that running twice does not create duplicates. */
export const sameFacts = (a, b) => JSON.stringify([a.status, a.price ?? null, a.sizesIn ?? [], a.sizesOut ?? []]) === JSON.stringify([b.status, b.price ?? null, b.sizesIn ?? [], b.sizesOut ?? []]);
