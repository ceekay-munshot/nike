// ONE-TIME test of the four stores that refuse simple visits. Report only: nothing here feeds the dashboard numbers.
// Firecrawl v2, raw HTML, basic proxy only, at most 15 credits, one try per page. No stealth, no repeats.
import fs from 'node:fs';
import path from 'node:path';
import { RUN_DIR, saveProof } from './lib/proof.mjs';

const MOST_CREDITS = 15;
const RESULT = 'data/difficult-stores.json';
const TESTS = [
  { store: "Dick's Sporting Goods", code: 'HJ5228-001', url: 'https://www.dickssportinggoods.com/p/nike-mens-v5-rnr-shoes-24nikmv5rnrblknthmns/24nikmv5rnrblknthmns' },
  { store: "Dick's Sporting Goods", code: 'CW2288-111', url: 'https://www.dickssportinggoods.com/p/nike-mens-air-force-1-07-shoes-16nikmrfrc1grywhtlfs/16nikmrfrc1grywhtlfs?color=White%2FWhite' },
  { store: 'JD Sports', code: 'HJ5228-001', url: 'https://www.jdsports.com/pdp/mens-nike-v5-rnr-casual-shoes/prod2874039/HJ5228/001' },
  { store: 'JD Sports', code: 'CW2288-111', url: 'https://www.jdsports.com/pdp/mens-nike-air-force-1-07-casual-shoes/prod2767626/CW2288/111' },
  { store: 'Finish Line', code: 'HJ5228-001', url: 'https://www.finishline.com/pdp/mens-nike-v5-rnr-casual-shoes/prod2874039/HJ5228/001' },
  { store: 'Finish Line', code: 'CW2288-111', url: 'https://www.finishline.com/pdp/mens-nike-air-force-1-07-casual-shoes/prod2767626/CW2288/111' },
  { store: 'Hibbett', code: 'HJ5228-001', url: 'https://www.hibbett.com/nike-v5-rnr-black-anthracite-mens-shoe/A6310.html' },
  { store: 'Hibbett', code: 'CW2288-111', url: 'https://www.hibbett.com/nike-air-force-1-07-white-white-mens-shoe/0881K.html' },
];

/** What can really be read in the page? Looks only at the page itself, not at its address. */
export function inspect(html, code) {
  const [style, colour] = code.split('-');
  const blocks = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].flatMap((m) => { try { return [JSON.parse(m[1])]; } catch { return []; } });
  const offers = [];
  const variants = [];
  const walk = (o) => { if (!o || typeof o !== 'object') return; if (o.offers && (o.size || o.color || o.sku || o.mpn)) { const f = [o.offers].flat()[0] || {}; variants.push({ sku: o.sku, mpn: o.mpn, colour: o.color, size: typeof o.size === 'object' ? o.size?.name : o.size, price: Number(f.price ?? f.lowPrice) || null, availability: String(f.availability || '').split('/').pop() || null }); } if (o.price !== undefined && (o.availability || o.priceCurrency)) offers.push({ price: Number(o.price), availability: String(o.availability || '').split('/').pop() || null }); for (const v of Object.values(o)) walk(v); };
  blocks.forEach(walk);
  const around = (re, n) => [...html.matchAll(re)].slice(0, n).map((m) => html.slice(Math.max(0, m.index - 60), m.index + 100).replace(/\s+/g, ' '));
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
  const sizeButtons = [...html.matchAll(/<(?:button|label|input|option)[^>]*?(?:aria-label|value|data-size)="(?:size[: ]*)?(\d{1,2}(?:\.[05])?)"[^>]*>/gi)].map((m) => ({ size: m[1], off: /disabled|sold|unavailable/i.test(m[0]) }));
  return {
    styleCodeReadable: new RegExp(`${style}[\\s-]*${colour}`, 'i').test(text) || JSON.stringify(blocks).toUpperCase().includes(code),
    pricesSeen: [...new Set(offers.map((o) => o.price).filter((n) => n > 0))].slice(0, 6),
    priceTextSeen: [...new Set(text.match(/\$\d{2,3}\.\d\d/g) || [])].slice(0, 6),
    codeAnywhereInPage: around(new RegExp(`${style}[\\s_/-]*${colour}`, 'gi'), 3), styleLabels: around(/(manufacturer|style|model|vendor|mfr)[^<>{}]{0,12}(number|code|#|id)\b/gi, 6),
    variantCount: variants.length, variants: variants.slice(0, 40), variantColours: [...new Set(variants.map((v) => v.colour).filter(Boolean))].slice(0, 40),
    sizesSeen: [...new Set(sizeButtons.map((s) => s.size))].slice(0, 30), sizesOff: [...new Set(sizeButtons.filter((s) => s.off).map((s) => s.size))].slice(0, 30),
  };
}

/** A page that was already tried is never tried again. */
async function firecrawl(key, before) {
  let credits = before.credits || 0;
  const results = [...(before.stores || [])];
  for (const t of TESTS) {
    if (results.some((r) => r.url === t.url)) continue;
    if (credits >= MOST_CREDITS) { results.push({ ...t, result: 'not_available', reason: 'Not tried: the 15-credit limit was reached.' }); continue; }
    if (results.some((r) => r.store === t.store && r.result === 'not_available')) continue; // refused once: move on
    let r;
    try {
      const res = await fetch('https://api.firecrawl.dev/v2/scrape', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ url: t.url, formats: ['rawHtml'], proxy: 'basic', maxAge: 0, timeout: 60000 }), signal: AbortSignal.timeout(90000) });
      const json = await res.json().catch(() => ({}));
      credits += json.data?.metadata?.creditsUsed ?? 1;
      const html = json.data?.rawHtml || '';
      const code = json.data?.metadata?.statusCode ?? res.status;
      const refused = !json.success || code >= 400 || /access denied|captcha|are you (a )?(human|robot)|pardon our interruption/i.test(html.slice(0, 20000)) || html.length < 5000;
      const seen = refused ? null : inspect(html, t.code);
      const usable = seen && seen.styleCodeReadable && (seen.pricesSeen.length || seen.priceTextSeen.length) && seen.sizesSeen.length;
      r = { ...t, result: refused ? 'not_available' : 'partly_readable', refused, answerCode: code, reason: refused ? `Refused or empty (code ${code}${json.error ? `, ${String(json.error).slice(0, 90)}` : ''}).` : usable ? 'The page opened and shows prices, sizes and the style code. Check by hand that they belong together.' : 'The page opened, but price, sizes or style code is missing.', seen };
      if (!refused) saveProof('difficult', `${t.store}-${t.code}`, { url: t.url, seen, start: html.slice(0, 4000) });
    } catch (e) { credits += 1; r = { ...t, result: 'not_available', refused: true, reason: `No answer (${e.message}).` }; }
    results.push(r);
    console.log(`${r.store} ${r.code}: ${r.result} - ${r.reason}${r.seen ? ` ${JSON.stringify(r.seen)}` : ''}`);
  }
  return { credits, results };
}

async function shopping(key) {
  const out = [];
  for (const [code, name] of [['HJ5228-001', 'Nike V5 RNR'], ['CW2288-111', "Nike Air Force 1 '07"], ['DD1391-100', 'Nike Dunk Low']]) {
    const url = new URL('https://serpapi.com/search.json');
    url.search = new URLSearchParams({ engine: 'google_shopping', q: `${name} ${code}`, gl: 'us', hl: 'en', api_key: key });
    try {
      const json = await (await fetch(url, { signal: AbortSignal.timeout(60000) })).json();
      const list = json.shopping_results || [];
      const hits = ["Dick's", 'JD Sports', 'Finish Line', 'Hibbett'].map((s) => { const h = list.filter((x) => String(x.source || '').toLowerCase().includes(s.toLowerCase())); return { store: s, results: h.length, exactCodeShown: h.some((x) => String(x.title).toUpperCase().includes(code)) }; });
      out.push({ code, totalResults: list.length, stores: hits, problem: json.error || undefined });
    } catch { out.push({ code, problem: 'No answer from the search service.' }); }
    console.log(JSON.stringify(out.at(-1)));
  }
  return out;
}

async function main() {
  const { FIRECRAWL_API_KEY: fc, SERPAPI_KEY: serp } = process.env;
  const before = fs.existsSync(RESULT) ? JSON.parse(fs.readFileSync(RESULT, 'utf8')) : {};
  const tested = fc ? await firecrawl(fc, before.status === 'tested' ? { credits: 4, ...before } : {}) : null;
  const google = serp ? await shopping(serp) : null;
  const out = {
    status: fc ? 'tested' : 'not_tested', testedAt: new Date().toISOString(), credits: tested?.credits,
    message: fc ? `Each page was tried once with the basic service. At most ${tested.credits} credits used.` : "Dick's, JD Sports, Finish Line and Hibbett refused simple visits. The one-time Firecrawl test could not run because the repository has no FIRECRAWL_API_KEY secret.",
    stores: tested?.results.map(({ refused, ...r }) => r) || [],
    googleShopping: google || 'Not tested: the repository has no SERPAPI_KEY secret.',
  };
  fs.mkdirSync(RUN_DIR, { recursive: true });
  fs.writeFileSync(path.join(RUN_DIR, 'difficult-stores.json'), JSON.stringify(out));
  console.log(out.message);
}
if (process.argv[1]?.endsWith('difficult-stores.mjs')) await main();
