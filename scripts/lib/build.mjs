// Turns the day files into the dashboard files. Everything is worked out again from the
// day files every time, so running twice can never create duplicates.
import { SIZES } from './sizes.mjs';
import { isGood } from './reading.mjs';
import { daysBetween } from './dates.mjs';
import { fullReadingOf } from './day-plan.mjs';
import { FAMILIES } from '../../config/families.mjs';
import { STORES } from '../../config/stores.mjs';

const round = (n) => Math.round(n * 10000) / 10000;
const flagged = (r, flag) => { r.flags = [...new Set([...(r.flags || []), flag])]; };
export const RANKING_LABEL = "position on the store's best-seller page";

export const sizePattern = (r) => ['in_stock', 'sold_out'].includes(r?.status) ? SIZES.map((s) => (r.sizesIn.includes(s) ? '1' : r.sizesOut.includes(s) ? '0' : '-')).join('') : null;

/** Walks through one shoe at one store, oldest reading first, and notes what changed. */
export function followShoe(shoe, store, days) {
  const events = [];
  const sizeState = new Map(); // size -> 'in' or 'out', from good readings only
  let lastGood = null; // the last good reading of any kind
  let lastShelf = null; // the last good reading that showed the shoe on the shelf
  let lastPrice = null;
  let wasListed = false;
  let missingDays = [];
  let disappearedOn = null;
  let firstListed = null;
  let rules = null;
  const add = (type, date, r, more) => events.push({ id: `${r.readAt}|${store}|${shoe.code}|${type}${more.scope ? `|${more.scope}` : ''}`, date, at: r.readAt, type, store, code: shoe.code, family: shoe.family, name: shoe.name, ...more, url: r.url });
  for (const day of days) {
    const key = `${shoe.code}|${store}`;
    const latest = day.readings[key];
    for (const r of [...(day.earlierToday?.[key] || []), latest].filter(isGood)) {
      if (rules !== null && (r.rules || 1) !== rules) { sizeState.clear(); lastShelf = null; lastPrice = null; }
      rules = r.rules || 1;
      if (r.status === 'not_listed') {
        if (wasListed && missingDays.at(-1) !== day.date) missingDays.push(day.date);
        if (missingDays.length === 3 && !disappearedOn) {
          disappearedOn = day.date;
          add('disappeared', day.date, r, { lastSeen: lastShelf?.date, note: 'Not listed on 3 good runs in a row.' });
        }
        lastGood = { date: day.date, reading: r };
        continue;
      }
      if (!wasListed && lastGood) add('new', day.date, r, { scope: 'shoe_at_store', note: 'One of our shoes is now listed at a store that did not have it.' });
      if (disappearedOn) add('new', day.date, r, { scope: 'back_at_store', note: `Listed again after it disappeared on ${disappearedOn}.` });
      firstListed ||= day.date;
      wasListed = true;
      missingDays = [];
      disappearedOn = null;
      const prev = lastShelf;
      const back = r.sizesIn.filter((s) => sizeState.get(s) === 'out');
      const gone = r.sizesOut.filter((s) => sizeState.get(s) === 'in');
      if (back.length) add('restock', day.date, r, { sizes: back, wholeShoe: prev?.reading.status === 'sold_out' || undefined, since: prev?.date });
      if (r.status === 'sold_out' && prev?.reading.status === 'in_stock') add('sold_out', day.date, r, { scope: 'whole_shoe', sizes: gone, since: prev.date });
      else if (gone.length) add('sold_out', day.date, r, { scope: 'some_sizes', sizes: gone, since: prev?.date });
      for (const s of r.sizesIn) sizeState.set(s, 'in');
      for (const s of r.sizesOut) sizeState.set(s, 'out');
      if (r.price !== null && lastPrice && r.price !== lastPrice.price) {
        const change = round((r.price - lastPrice.price) / lastPrice.price);
        const check = Math.abs(change) > 0.5 && daysBetween(lastPrice.date, day.date) <= 1;
        if (check) flagged(r, 'price_moved_over_50_percent');
        add('price_change', day.date, r, { from: lastPrice.price, to: r.price, change, since: lastPrice.date, check: check || undefined });
      }
      if (r.price !== null) lastPrice = { price: r.price, date: day.date };
      lastGood = { date: day.date, reading: r };
      lastShelf = lastGood;
    }
  }
  return { events, lastGood, lastShelf, disappearedOn, firstListed, notListedDays: missingDays.length };
}

/** Counts for one family at one store on one day. Sold-out colours are listed but never count as a discount. */
export function countFamily(result, reference) {
  if (result.status !== 'ok') return null;
  let discounted = [];
  let available = 0;
  let over70 = 0;
  for (const [code, price, storeOriginal, inStock] of result.colours) {
    if (inStock === 0 || price === null) continue;
    available++;
    const original = reference.get(code) ?? storeOriginal;
    const d = original ? (original - price) / original : 0;
    if (d >= 0.01) discounted.push(d);
    if (d > 0.7) over70++;
  }
  const sum = discounted.reduce((a, b) => a + b, 0);
  return { listed: result.colours.length, available, onDiscount: discounted.length, averageDiscount: discounted.length ? round(sum / discounted.length) : null, averageDiscountAllColours: available ? round(sum / available) : null, over70 };
}

export function buildAll({ days, shoes, extra = [], now = new Date().toISOString(), familiesAt, past = null, otherStores = null }) {
  days = [...days].sort((a, b) => (a.date < b.date ? -1 : 1));
  const today = days.at(-1);
  const events = [];
  const followed = new Map();
  // The extra shoes are followed and shown like the others, but they stay in their own list: no count and no average uses them.
  const everyShoe = [...shoes, ...extra];
  for (const shoe of everyShoe) for (const store of STORES) {
    const f = followShoe(shoe, store.id, days);
    followed.set(`${shoe.code}|${store.id}`, f);
    events.push(...(shoe.extra ? f.events.map((e) => ({ ...e, extra: true })) : f.events));
  }

  // --- families, new colours ---
  const reference = new Map(); // our own original price, else Nike.com's original price for the same code
  const familyRows = [];
  const firstGood = new Map(); // family|store -> first day we could read it: everything seen that day is the starting point
  const styles = new Map();
  for (const day of days) {
    for (const [key, f] of Object.entries(day.families)) if (key.endsWith('|nike') && f.status === 'ok') for (const [code, , original] of f.colours) if (original) reference.set(code, original);
    for (const s of shoes) reference.set(s.code, s.originalPrice);
    for (const [key, f] of Object.entries(day.families)) {
      const [family, store] = key.split('|');
      const n = countFamily(f, reference);
      familyRows.push([day.date, family, store, f.status, n?.listed ?? null, n?.available ?? null, n?.onDiscount ?? null, n?.averageDiscount ?? null, n?.averageDiscountAllColours ?? null, f.partial ? 1 : 0]);
      if (!n) continue;
      if (!firstGood.has(key)) firstGood.set(key, day.date);
      for (const [code, price, original, , justIn] of f.colours) {
        const seen = styles.get(code) || styles.set(code, { code, title: day.titles?.[code] || '', family, firstSeen: day.date, firstStore: store, atStart: firstGood.get(key) === day.date, justIn: 0, partialPage: !!f.partial, price, original, stores: {} }).get(code);
        seen.stores[store] ||= day.date;
        if (seen.firstSeen === day.date && justIn) seen.justIn = 1;
        if (seen.firstSeen === day.date && firstGood.get(key) === day.date) seen.atStart = true;
        if (!seen.title && day.titles?.[code]) seen.title = day.titles[code];
      }
    }
  }
  for (const s of styles.values()) if (!s.atStart) events.push({ id: `${s.firstSeen}|${s.firstStore}|${s.code}|new|new_colour`, date: s.firstSeen, at: days.find((d) => d.date === s.firstSeen).families[`${s.family}|${s.firstStore}`].readAt, type: 'new', scope: 'new_colour', store: s.firstStore, code: s.code, family: s.family, name: s.title, justIn: !!s.justIn, price: s.price, note: s.justIn ? 'First time seen, and the store tags it as just in.' : s.partialPage ? 'First time seen on a page that only shows part of the range, so it may not be a real launch.' : 'First time seen. The store does not tag it as just in.' });
  events.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));

  // --- latest and history ---
  const latest = {};
  const series = {};
  for (const shoe of everyShoe) for (const store of STORES) {
    const key = `${shoe.code}|${store.id}`;
    const f = followed.get(key);
    const r = today?.readings[key];
    const good = isGood(r);
    const cell = { status: r?.status || 'error', readAt: r?.readAt || null, url: r?.url || store.origin, stale: !good };
    if (!r) cell.reason = 'Not read yet today.';
    const src = good ? r : null;
    if (src) Object.assign(cell, src, { stale: false });
    delete cell.code; delete cell.store;
    if (r && !good) cell.reason = r.reason;
    if (src && ['in_stock', 'sold_out'].includes(src.status)) cell.sizes = sizePattern(src);
    if (!good && f.lastGood) {
      const g = f.lastGood.reading;
      cell.lastGood = { date: f.lastGood.date, status: g.status, price: g.price ?? null, discount: g.discount ?? null, sizesIn: g.sizesIn, sizes: sizePattern(g) };
    }
    if (f.disappearedOn) cell.disappearedOn = f.disappearedOn;
    latest[key] = cell;
    series[key] = days.filter((d) => d.readings[key]).map((d) => { const x = d.readings[key]; return [d.date, x.status, x.price ?? null, x.discount ?? null, sizePattern(x), ...(x.flags?.length ? [x.flags] : [])]; });
  }

  // --- rankings ---
  const rankings = { label: RANKING_LABEL, note: 'This is where the family first appears on the page. It is not a sales rank. null means "not on first page".', stores: {} };
  for (const store of ['nike', 'footlocker']) {
    rankings.stores[store] = {
      url: today?.rankings[store]?.url || null,
      days: days.filter((d) => d.rankings[store]).map((d) => { const x = d.rankings[store]; return x.status === 'ok' ? { date: d.date, status: 'ok', readAt: x.readAt, outOf: x.outOf, positions: x.positions } : { date: d.date, status: x.status, readAt: x.readAt, reason: x.reason }; }),
    };
  }

  // --- products ---
  const products = {
    updatedAt: now, sizes: SIZES, stores: STORES, groups: ['Established', 'Newer', 'Rivals'],
    families: FAMILIES.map(({ id, name, group, brand, counts, familyLevelOnly }) => ({ id, name, group, brand, counts, familyLevelOnly })),
    shoes: shoes.map((s) => describe(s)),
    extra: extra.map((s) => describe(s)),
  };
  function describe(s) {
      const at = Object.fromEntries(STORES.map((st) => { const f = followed.get(`${s.code}|${st.id}`); return [st.id, { firstListed: f.firstListed, disappearedOn: f.disappearedOn || undefined }]; }));
      const find = (k) => STORES.map((st) => followed.get(`${s.code}|${st.id}`).lastShelf?.reading[k]).find(Boolean) || null;
      return { code: s.code, name: s.name, brand: s.brand, family: s.family, group: s.group, colour: find('colour'), originalPrice: s.originalPrice, image: find('image'), listedByNike: find('listedByNike'), note: s.note, ...(s.extra && { extra: true }), stores: at };
  }

  // --- health ---
  const health = { updatedAt: now, date: today?.date || null, lastRun: today?.runs.at(-1) || null, fullReading: fullReadingOf(today), stores: {}, otherStores };
  for (const store of STORES) {
    const mine = shoes.filter((s) => store.id !== 'nike' || s.checkNikeCom);
    const got = mine.filter((s) => isGood(today?.readings[`${s.code}|${store.id}`]));
    const fams = familiesAt(store.id);
    const famGot = fams.filter((f) => today?.families[`${f}|${store.id}`]?.status === 'ok');
    const lastGoodAt = days.flatMap((d) => mine.map((s) => d.readings[`${s.code}|${store.id}`])).filter(isGood).map((r) => r.readAt).sort().at(-1) || null;
    const problems = [...new Set([...mine.map((s) => today?.readings[`${s.code}|${store.id}`]), ...fams.map((f) => today?.families[`${f}|${store.id}`])].filter((r) => r && !isGood(r) && r.status !== 'ok').map((r) => r.reason))];
    const share = got.length / mine.length;
    const famShare = famGot.length / fams.length;
    const ok = share >= 0.8 && famShare >= 0.8;
    const listed = got.filter((s) => today.readings[`${s.code}|${store.id}`].status !== 'not_listed').length;
    const message = got.length === mine.length && famGot.length === fams.length
      ? `All good. ${store.name} answered for all ${mine.length} shoes. It lists ${listed} of them.`
      : `${store.name} answered for ${got.length} of ${mine.length} shoes and ${famGot.length} of ${fams.length} families. ${problems.slice(0, 2).join(' ')}${ok ? ' The rest is fine.' : ' Please check this store.'}`.trim();
    health.stores[store.id] = { name: store.name, ok, lastGoodAt, expected: mine.length, received: got.length, familiesExpected: fams.length, familiesReceived: famGot.length, ...(extra.length && { extraExpected: extra.filter((s) => store.id !== 'nike' || s.checkNikeCom).length, extraReceived: extra.filter((s) => isGood(today?.readings[`${s.code}|${store.id}`])).length }), rankings: today?.rankings[store.id]?.status, message };
  }

  return {
    'products.json': products,
    'latest.json': { updatedAt: now, date: today?.date || null, note: 'sizes is a 9-character pattern for US 8 to 12: 1 = in stock, 0 = sold out, - = the store does not offer that size.', readings: latest },
    'history.json': { updatedAt: now, sizes: SIZES, columns: ['date', 'status', 'price', 'discount', 'sizes', 'flags'], series },
    'events.json': { updatedAt: now, events },
    'families.json': {
      updatedAt: now,
      note: 'averageDiscount covers only the colours on discount. averageDiscountAllColours covers every available colour. partial = 1 means the store only shows us part of its range.',
      columns: ['date', 'family', 'store', 'status', 'listed', 'available', 'onDiscount', 'averageDiscount', 'averageDiscountAllColours', 'partial'],
      rows: familyRows,
      partialNotes: Object.fromEntries(Object.entries(today?.families || {}).filter(([, f]) => f.partialNote).map(([k, f]) => [k, f.partialNote])),
      sources: Object.fromEntries(Object.entries(today?.families || {}).map(([k, f]) => [k, f.url])),
      newColours: [...styles.values()].filter((s) => !s.atStart).map(({ atStart, ...s }) => s),
    },
    'styles.json': { updatedAt: now, note: 'Every style code we have seen in the families, with the first date we saw it. atStart = 1: it was already there when we started, so it is not a launch we caught.', columns: ['code', 'title', 'family', 'firstSeen', 'firstStore', 'justIn', 'atStart'], rows: [...styles.values()].map((s) => [s.code, s.title, s.family, s.firstSeen, s.firstStore, s.justIn, s.atStart ? 1 : 0]) },
    'rankings.json': rankings,
    'health.json': health,
    'past.json': past || { label: 'old saved copy', status: 'not_tried', message: 'The one-time look at old saved copies has not run yet.', copies: [] },
    today,
  };
}
