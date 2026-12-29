// Today's offer of each store, in the store's own words. One page per store, once a day.
// Only offers for everybody count. An offer that needs an email, a text sign-up, a membership or a personal account is left out.
import { readState } from './footlocker-page.mjs';

export const OFFER_PAGES = { nike: '/promo-code', footlocker: '/', champs: '/', shoepalace: '/pages/flash-sale', dtlr: '/' };

const PERSONAL = /\b(sign[- ]?up|e-?mail|text(s| us| message)?|sms|member(s|ship)?|FLX|students?|birthday|military|first responders?|educators?|teachers?|app[- ]only|in the app|loyalty|account)\b/i;
const letters = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;|&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/&nbsp;|&#160;/g, ' ').replace(/&quot;/g, '"').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();

const CODE = /\bcode:?\s+["“]?([A-Z][A-Z0-9]{3,14})\b/i;
const NOT_A_CODE = /^(required|needed|eligible|exclusions?|valid|applied|below|above|check|terms|must)$/i;
/** The code inside a sentence, always as the store writes it: "with code XTRA20!" -> "XTRA20". */
export function codeIn(text) {
  const code = letters(text).match(CODE)?.[1];
  // a code is written in capitals or has a number in it: "code required" is not one
  return code && !NOT_A_CODE.test(code) && (code === code.toUpperCase() || /\d/.test(code)) ? code.toUpperCase() : null;
}
/** The percent that belongs to the code: "up to 60% off, plus 20% off sale items with code X" -> 20. "Up to" alone is no exact percent. */
export function percentForCode(text) {
  const t = letters(text);
  const at = t.search(CODE);
  if (at < 0) return null;
  const all = [...t.matchAll(/(up to\s+)?(\d{1,2})\s?% off/gi)].filter((m) => !m[1]);
  const before = all.filter((m) => m.index < at).at(-1);
  const p = before ?? (all.length === 1 ? all[0] : null);
  return p ? Number(p[2]) : null;
}
/** What the code works on, as far as the store says it. */
export const scopeOf = (text) => (/\bsale (items|styles|shoes)\b/i.test(letters(text)) ? 'sale items' : /\bselect(ed)? (styles|items)\b/i.test(letters(text)) ? 'select styles' : null);
const conditionsIn = (text) => [...letters(text).matchAll(/(exclusions apply|select styles[^.,;|]*|terms apply|while supplies last|orders? (?:over|of) \$\d+|\$\d+\+)/gi)].map((m) => m[1].trim()).filter((x, i, l) => l.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i);

export function offerOf(words, more = {}) {
  const w = letters(words);
  const code = codeIn(w);
  return { words: w, ...(code && { code, percent: percentForCode(w), worksOn: scopeOf(w) }), conditions: conditionsIn(w), ...more };
}
const looksLikeOffer = (w) => /\d{1,2}\s?% off|\$\d+ off|\bcode\b/i.test(w);
const rank = (o) => (o.code ? (o.worksOn ? 0 : 1) : /%|\$/.test(o.words) && !/free shipping/i.test(o.words) ? 2 : 3); // a code first, then money off, then the rest
const unique = (list) => { const seen = new Set(); return [...list].sort((a, b) => rank(a) - rank(b)).filter((o) => { const k = o.code ?? o.words.toLowerCase().replace(/[^a-z0-9%$]+/g, ' ').replace(/ exclusions apply| shop now/g, '').trim(); if (seen.has(k)) return false; seen.add(k); return true; }); };

/** Foot Locker and Champs: the texts of the banners on the home page, out of the page data. */
export function readFootLockerOffers(html) {
  const state = readState(html);
  if (!state) return null;
  const found = [];
  (function walk(o, depth) {
    if (!o || typeof o !== 'object' || depth > 40) return;
    if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
    // one banner = its heading, the line under it and its small print
    const parts = [o.heading, o.subHeading, o.disclaimerText].map((x) => (typeof x === 'string' ? letters(x) : '')).filter(Boolean);
    if (looksLikeOffer(parts.join(' '))) found.push(parts.map((p) => p.replace(/[.\s]+$/, '')).join('. '));
    for (const v of Object.values(o)) walk(v, depth + 1);
  })(state, 0);
  return { offers: unique(found.filter((w) => !PERSONAL.test(w)).map((w) => offerOf(w))), personal: unique(found.filter((w) => PERSONAL.test(w)).map((words) => ({ words }))).length };
}

/** Shoe Palace: the pictures of the flash sale carry their words, such as "60% off sale, use code FLASH60". */
export function readShoePalaceOffers(html) {
  if (!/flash/i.test(html)) return null;
  const alts = [...html.matchAll(/<img[^>]*\salt="([^"]*)"/gi)].map((m) => letters(m[1])).filter((w) => looksLikeOffer(w) && codeIn(w) && !PERSONAL.test(w));
  return { offers: unique(alts.map((w) => offerOf(w))), personal: 0 };
}

/** DTLR: the lines of the bar at the top of the home page. */
export function readDtlrOffers(html) {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ');
  const bar = [...text.matchAll(/<([a-z-]+)[^>]*class="[^"]*announcement[^"]*"[^>]*>([\s\S]{0,4000}?)<\/\1>/gi)].flatMap((m) => m[2].split(/<\/(?:p|div|a|span|li|h\d)>/i)).map(letters).filter((w) => w && w.length < 200);
  const said = bar.filter((w) => looksLikeOffer(w) || /free shipping/i.test(w));
  if (!bar.length) return null;
  return { offers: unique(said.filter((w) => !PERSONAL.test(w)).map((w) => offerOf(w))), personal: said.filter((w) => PERSONAL.test(w)).length };
}

/** Nike: the page answers questions such as "Do students get a discount?". Those are personal offers. */
export function readNikeOffers(html) {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ');
  if (!/promos? (&amp;|&|and) discounts/i.test(text)) return null;
  const lines = text.split(/<\/(?:p|div|h\d|li|button)>/i).map(letters).filter((w) => w.length > 8 && w.length < 300 && looksLikeOffer(w));
  return { offers: unique(lines.filter((w) => codeIn(w) && !PERSONAL.test(w)).map((w) => offerOf(w))), personal: unique(lines.filter((w) => PERSONAL.test(w)).map((w) => ({ words: w }))).length };
}

const READ = { nike: readNikeOffers, footlocker: readFootLockerOffers, champs: readFootLockerOffers, shoepalace: readShoePalaceOffers, dtlr: readDtlrOffers };
export const readOffers = (store, html) => READ[store](html);

/** One page per store. A page we could not read is never "no offer". */
export async function visitOffer(store, visitor) {
  const path = OFFER_PAGES[store.id];
  const url = store.origin + path;
  const res = await visitor.get(path);
  const readAt = new Date().toISOString();
  if (res.kind !== 'ok') return { status: res.kind === 'blocked' ? 'blocked' : 'error', url, readAt, reason: res.reason };
  const got = readOffers(store.id, res.text);
  if (!got) return { status: 'error', url, readAt, reason: 'The page opened, but it looks different now.' };
  return { status: 'ok', url, readAt, offers: got.offers.slice(0, 8), ...(got.personal && { personalOffers: true }) };
}
