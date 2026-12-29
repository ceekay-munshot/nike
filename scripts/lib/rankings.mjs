import { FAMILIES } from '../../config/families.mjs';

/**
 * Where each family first appears on a store's best-seller page.
 * rows: one entry per position; each entry is the list of products shown at that position.
 * A family that is not there gets position null and "not on first page". Never zero.
 */
export function rankList(rows, families = FAMILIES) {
  return Object.fromEntries(families.map((f) => {
    for (const [i, products] of rows.entries()) {
      const hit = products.find((p) => f.match.test(p.title) && !f.not?.test(p.title));
      if (hit) return [f.id, { position: i + 1, code: hit.code, title: hit.title.trim(), who: hit.who || undefined, onDiscount: hit.price !== null && hit.original !== null ? hit.price < hit.original : undefined }];
    }
    return [f.id, { position: null, note: 'not on first page' }];
  }));
}
