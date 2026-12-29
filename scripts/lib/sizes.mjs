import fs from 'node:fs';
export const CONFIG = JSON.parse(fs.readFileSync(new URL('../../config/shoes.json', import.meta.url), 'utf8'));
export const SIZES = CONFIG.sizes;
/** The 20 shoes and the 2 extra ones: everything we read. Only CONFIG.shoes (the 20) counts in numbers. */
export const ALL_SHOES = [...CONFIG.shoes, ...(CONFIG.extra || [])];

/** "08.0" -> "8", "10.5" -> "10.5". Anything that is not a plain number (kids' "7C") -> null. */
export function plainSize(text) {
  const m = String(text ?? '').trim().match(/^0?(\d{1,2})(?:\.(0|5))?$/);
  return m ? m[1] + (m[2] === '5' ? '.5' : '') : null;
}

/** Men's size out of a two-way label: "M 8 / W 9.5", "W9.5 / M8.0", "M12.0". */
export function mensSizeFromLabel(label) {
  const m = String(label ?? '').match(/\bM\s*(\d{1,2}(?:\.\d)?)/);
  return m ? plainSize(m[1]) : null;
}
