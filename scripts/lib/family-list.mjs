import { FAMILIES } from '../../config/families.mjs';

const WOMEN_OR_KIDS = /women|girl|boy|kid|toddler|infant|baby|school|crib/i;

/** Is this a men's (or unisex) adult shoe? "who" is the store's own men's/women's wording. */
export function isMens({ brand, code, who }) {
  // New Balance: M and U style codes are men's and unisex, even where a store files them under women.
  if (brand === 'New Balance') return /^(M|U)/i.test(code || '') && !/girl|boy|kid|toddler|infant|baby|school|crib/i.test(who || '');
  return !WOMEN_OR_KIDS.test(who || '');
}

/** Keeps the men's colours of one family, one line per style code. The first mention wins. */
export function pickFamily(familyId, items) {
  const family = FAMILIES.find((f) => f.id === familyId);
  const byCode = new Map();
  for (const it of items) {
    if (!it.code || byCode.has(it.code)) continue;
    if (!family.match.test(it.title) || family.not?.test(it.title) || family.not?.test(it.who || '')) continue;
    if (!isMens({ brand: family.brand, code: it.code, who: it.who })) continue;
    byCode.set(it.code, { code: it.code, title: it.title.trim(), price: it.price ?? null, original: it.original ?? null, inStock: it.inStock ?? null, justIn: it.justIn ?? null });
  }
  return [...byCode.values()];
}

export const familyResult = (family, store, status, more = {}) => ({ family, store, status, readAt: new Date().toISOString(), ...more });
