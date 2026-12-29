import { chromium } from 'playwright';
import { nextData } from '../lib/embedded-json.mjs';
import { mensSizeFromLabel, plainSize } from '../lib/sizes.mjs';
import { plainReading, shelfReading } from '../lib/reading.mjs';
import { pickFamily, familyResult } from '../lib/family-list.mjs';
import { rankList } from '../lib/rankings.mjs';
import { saveProof } from '../lib/proof.mjs';
import { judge, pause } from '../lib/visit.mjs';
import { FAMILY_SOURCES } from '../../config/families.mjs';

const BEST = '/w/mens-best-shoes-76m50znik1zy7ok';

/** Every colour in the page's product groups, one entry per style code. */
export function parseProducts(html) {
  const props = nextData(html)?.props?.pageProps;
  if (!props) return null;
  const products = new Map();
  for (const group of props.productGroups || []) for (const [code, p] of Object.entries(group.products || {})) if (!products.has(code)) products.set(code, p);
  return { groupKey: props.groupKey || null, products };
}

/** Real stock: the "product_details_availability" answer. Style code -> sizes. */
export function parseAvailability(json) {
  const stock = new Map();
  for (const s of json?.sizes || []) {
    if (/wide|narrow/i.test(s.groupingLabel || '')) continue; // other widths would hide or fake a normal size
    const size = mensSizeFromLabel(s.localizedLabel) || plainSize(s.label);
    if (!size) continue;
    const level = s.availability?.ship ?? null;
    const list = stock.get(s.productCode) || stock.set(s.productCode, []).get(s.productCode);
    list.push({ size, inStock: s.availability?.isAvailable === true && level !== 'OOS', level });
  }
  return stock;
}

/** Compares the stock answer with the greyed-out size buttons on the page. */
export function compareButtons(sizes, buttons) {
  if (!buttons?.length) return 'not_checked';
  const shown = new Map(buttons.map((b) => [mensSizeFromLabel(b.label) || plainSize(b.label), !b.grey]));
  const wrong = sizes.filter((s) => shown.has(s.size) && shown.get(s.size) !== s.inStock).map((s) => s.size);
  return wrong.length ? `differs: ${wrong.join(', ')}` : 'matches';
}

/** Trap: product.sizes[].status says ACTIVE even when sold out, so it is never used here. */
export function parseShoe(shoe, product, stock, { url, buttonCheck = 'not_checked' }) {
  if (!product) return plainReading(shoe, 'nike', 'not_listed', { url, reason: 'Nike.com has no page for this shoe.' });
  const sizes = stock?.get(shoe.code);
  if (!sizes) return plainReading(shoe, 'nike', 'error', { url, reason: "The page opened but Nike's stock answer for this shoe did not arrive." });
  const { currentPrice, initialPrice } = product.prices || {};
  return shelfReading(shoe, 'nike', {
    url: product.pdpUrl?.url || url,
    sizes: sizes.map((s) => ({ ...s, price: s.inStock ? currentPrice : null })),
    extra: {
      storeListPrice: initialPrice, colour: product.colorDescription,
      nikeTags: product.featuredAttributes || [], nikeSaleState: product.statusModifier,
      noCouponsAllowed: typeof product.isPromoExclusion === 'boolean' ? product.isPromoExclusion : undefined,
      listedByNike: product.availabilityDate ? product.availabilityDate.slice(0, 10) : undefined,
      image: product.contentImages?.find((c) => c.cardType === 'image')?.properties?.squarish?.url,
      buttonCheck, flags: buttonCheck.startsWith('differs') ? ['size_buttons_differ'] : [],
    },
  });
}

export function groupColours(products, stock) {
  return [...products.entries()].map(([code, p]) => {
    const sizes = stock.get(code);
    return { code, title: p.productInfo?.title || '', who: (p.genders || []).includes('MEN') ? 'men' : 'women', price: p.prices?.currentPrice ?? null, original: p.prices?.initialPrice ?? null, inStock: sizes ? (sizes.some((s) => s.inStock) ? 1 : 0) : null, justIn: (p.featuredAttributes || []).includes('JUST_IN') ? 1 : 0 };
  });
}

/** The product tiles of a family or best-seller page. One row per position. */
export function parseWall(groupings) {
  return (groupings || []).map((g) => (g.products || []).filter((p) => /^[A-Z0-9]{6}-\d{3}$/.test(p.productCode || '') && !(p.featuredAttributes || []).includes('CUSTOMIZED')).map((p) => {
    const tags = p.featuredAttributes || [];
    return { code: p.productCode, title: p.copy?.title || '', who: p.copy?.subTitle || '', price: p.prices?.currentPrice ?? null, original: p.prices?.initialPrice ?? null, inStock: tags.includes('OUT_OF_STOCK') || tags.includes('COMING_SOON') ? 0 : null, justIn: tags.includes('JUST_IN') ? 1 : 0, tags };
  }));
}
export const readWall = (html) => { const p = nextData(html)?.props?.pageProps; return p?.initialState?.Wall || p?.Wall || null; };

const trim = (p) => ({ styleColor: p.styleColor, genders: p.genders, colorDescription: p.colorDescription, prices: p.prices, availabilityDate: p.availabilityDate, featuredAttributes: p.featuredAttributes, statusModifier: p.statusModifier, isPromoExclusion: p.isPromoExclusion, title: p.productInfo?.title });

export async function read(store, visitor, job) {
  const out = { readings: [], families: [], rankings: null };
  const groups = new Map(); // groupKey -> { products, stock, url }
  let browser;
  const newPage = async () => {
    browser ||= await chromium.launch();
    const page = await browser.newPage();
    await page.route(/\.(png|jpe?g|webp|avif|gif|mp4|woff2?)(\?|$)|\/a\/images\//i, (r) => r.abort());
    return page;
  };

  /** Opens one product page like a normal visitor and keeps the stock answer the page asks for itself. */
  const openGroup = async (path) => {
    const url = store.origin + path;
    if (visitor.refusals >= 3) return { kind: 'blocked', reason: 'Nike.com refused three visits in a row, so we stopped asking today.', url };
    const no = await visitor.mayVisit(url);
    if (no) return { ...no, url };
    let last;
    for (let round = 0; round < 2; round++) {
      await visitor.waitTurn();
      const page = await newPage();
      try {
        const answer = page.waitForResponse((r) => /product_details_availability/.test(r.url()) && r.ok(), { timeout: 25000 }).then((r) => r.json()).catch(() => null);
        const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        const html = await res.text();
        const verdict = judge(res.status(), res.status() === 200 ? '' : html);
        visitor.refusals = verdict.kind === 'blocked' ? visitor.refusals + 1 : 0;
        if (verdict.kind !== 'ok') { last = { ...verdict, url }; if (verdict.kind === 'error') continue; return last; }
        const parsed = parseProducts(html);
        if (!parsed?.products.size) { last = { kind: 'error', reason: 'The page layout changed: the product data block is missing.', url }; continue; }
        const json = await answer;
        const stock = json ? parseAvailability(json) : new Map();
        let buttons = [];
        if (json) {
          await page.waitForSelector('[data-testid="pdp-grid-selector-item"]', { timeout: 6000 }).catch(() => {});
          await page.waitForTimeout(1200);
          buttons = await page.$$eval('[data-testid="pdp-grid-selector-item"]', (els) => els.map((e) => ({ label: e.textContent.trim(), grey: /\bdisabled\b/.test(e.className) || !!e.querySelector('input:disabled') }))).catch(() => []);
        }
        last = { kind: 'ok', ...parsed, stock, buttons, shownCode: page.url().split('/').pop().split('?')[0], url: page.url() };
        if (json) return last;
      } catch (e) {
        last = { kind: 'error', reason: `The page did not open properly (${e.message.split('\n')[0]}).`, url };
      } finally {
        await page.close();
      }
      await pause(3000);
    }
    return last;
  };
  const keep = (g) => {
    if (g.kind === 'ok' && g.groupKey && !(groups.get(g.groupKey)?.stock.size)) {
      groups.set(g.groupKey, g);
      saveProof('nike', `group-${g.groupKey}`, { url: g.url, products: [...g.products.values()].map(trim), stock: Object.fromEntries(g.stock), buttons: { code: g.shownCode, list: g.buttons } });
    }
    return g;
  };

  try {
    for (const shoe of job.shoes) {
      if (!shoe.checkNikeCom) { out.readings.push(plainReading(shoe, 'nike', 'not_listed', { url: store.origin, reason: 'Nike.com does not sell this brand.' })); continue; }
      const url = `${store.origin}/t/x/${shoe.code}`;
      const g = [...groups.values()].find((x) => x.products.has(shoe.code)) || keep(await openGroup(`/t/x/${shoe.code}`));
      if (g.kind === 'not_found') { out.readings.push(parseShoe(shoe, null, null, { url })); continue; }
      if (g.kind !== 'ok') { out.readings.push(plainReading(shoe, 'nike', g.kind, { url, reason: g.reason })); continue; }
      const sizes = g.stock.get(shoe.code) || [];
      out.readings.push(parseShoe(shoe, g.products.get(shoe.code), g.stock, { url, buttonCheck: g.shownCode === shoe.code ? compareButtons(sizes, g.buttons) : 'not_checked' }));
    }

    const { walls, groups: wanted } = FAMILY_SOURCES.nike;
    for (const w of wanted.filter((x) => job.families.includes(x.family))) {
      const g = groups.get(w.groupKey) || keep(await openGroup(w.path));
      const url = store.origin + w.path;
      out.families.push(g.kind === 'ok' && g.stock.size
        ? familyResult(w.family, 'nike', 'ok', { url, partial: false, colours: pickFamily(w.family, groupColours(g.products, g.stock)) })
        : familyResult(w.family, 'nike', g.kind === 'blocked' ? 'blocked' : 'error', { url, reason: g.reason || 'The stock answer did not arrive.' }));
    }
    for (const w of walls.filter((x) => x.families.some((f) => job.families.includes(f)))) {
      const url = store.origin + w.path;
      const res = await visitor.get(w.path);
      const wall = res.kind === 'ok' ? readWall(res.text) : null;
      const mine = w.families.filter((f) => job.families.includes(f));
      if (!wall?.productGroupings?.length) {
        for (const f of mine) out.families.push(familyResult(f, 'nike', res.kind === 'ok' ? 'error' : res.kind, { url, reason: res.reason || 'The family page opened but showed no products.' }));
        continue;
      }
      let rows = wall.productGroupings;
      const total = wall.pageData?.totalResources ?? rows.length;
      if (rows.length < total) rows = rows.concat(await scrollForMore(newPage, visitor, url, total - rows.length));
      const items = parseWall(rows).flat();
      saveProof('nike', `wall-${w.path}`, { url, total, shown: rows.length, items });
      const partial = rows.length < total;
      for (const f of mine) out.families.push(familyResult(f, 'nike', 'ok', { url, partial, partialNote: partial ? `Only ${rows.length} of ${total} product tiles loaded.` : undefined, colours: pickFamily(f, items) }));
    }
    if (job.rankings) {
      const res = await visitor.get(BEST);
      const rows = res.kind === 'ok' ? parseWall(readWall(res.text)?.productGroupings) : [];
      if (rows.length) saveProof('nike', 'best-sellers', rows);
      out.rankings = rows.length
        ? { status: 'ok', readAt: new Date().toISOString(), url: store.origin + BEST, outOf: rows.length, positions: rankList(rows, job.familyList.filter((f) => f.brand === 'Nike')) }
        : { status: res.kind === 'ok' ? 'error' : res.kind, readAt: new Date().toISOString(), url: store.origin + BEST, reason: res.reason || 'The best-seller page opened but showed no products.' };
    }
  } finally {
    await browser?.close();
  }
  return out;
}

/** Scrolls down like a visitor until the rest of the tiles have loaded. */
async function scrollForMore(newPage, visitor, url, missing) {
  await visitor.waitTurn();
  const page = await newPage();
  const extra = new Map();
  page.on('response', async (r) => {
    if (!/product_wall/.test(r.url()) || !r.ok()) return;
    const json = await r.json().catch(() => null);
    for (const g of json?.productGroupings || []) extra.set(g.products?.[0]?.productCode, g);
  });
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    const start = Date.now();
    while (extra.size < missing && Date.now() - start < 25000) { await page.mouse.wheel(0, 2500); await page.waitForTimeout(400); }
  } catch { /* the caller sees that tiles are missing and marks the count as partial */ } finally {
    await page.close();
  }
  return [...extra.values()];
}
