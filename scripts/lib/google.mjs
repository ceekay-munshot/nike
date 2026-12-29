// Google Shopping and Google Trends through SerpApi. Runs only with the GitHub secret SERPAPI_KEY.
// Written from SerpApi's public description of its answers. It has not met a real answer yet, because there is no key:
// an answer that looks different is an error, never "not available" and never a price.
import { daysBetween } from './dates.mjs';

const flat = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const words = (s) => String(s ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

/** One search. The key only goes to serpapi.com and is taken out of every message. */
export async function askSerpApi(params, { key, fetchImpl = fetch }) {
  const url = new URL('https://serpapi.com/search.json');
  for (const [k, v] of Object.entries({ ...params, api_key: key })) url.searchParams.set(k, v);
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(60000) });
    const json = await res.json().catch(() => null);
    if (res.status === 401 || res.status === 403) return { problem: 'Google service: the key was not accepted.', stop: true };
    if (res.status === 429) return { problem: 'Google service: no searches left on this plan.', stop: true };
    if (!json || res.status >= 400) return { problem: `Google service: answer with code ${res.status}.` };
    if (json.error) return /hasn't returned any results/i.test(json.error) ? { empty: true } : { problem: 'Google service: it could not answer this search.' };
    return { json };
  } catch (e) {
    return { problem: `Google service: ${e.name === 'TimeoutError' ? 'too slow' : 'no connection'}.` };
  }
}

/** Does this offer clearly mean our shoe? The exact style code, or the model and every word of the colour. */
export function matchOf(offer, shoe, colour) {
  if ([offer.title, offer.link].some((t) => flat(t).includes(flat(shoe.code)))) return 'style code';
  const have = new Set(words(offer.title));
  const model = words(shoe.name.replace(/'.*?'/g, '')), tones = [...new Set(words(colour))];
  if (!tones.length || have.has('kids') || have.has('toddler') || have.has('women') || have.has('womens')) return null;
  return [...model, ...tones].every((w) => have.has(w)) ? 'model and colour' : null;
}
/** The price of one store out of the store list of one product: { price, link, matchedBy } or { reason }. */
export function priceFrom(offers, store, shoe, colour) {
  const mine = offers.filter((o) => String(o.name ?? '').trim().toLowerCase() === store.name.toLowerCase());
  if (!mine.length) return { reason: 'not in the list of sellers' };
  for (const o of mine) {
    const host = hostOf(o.link);
    if (host !== store.host && !host.endsWith(`.${store.host}`)) continue;
    const matchedBy = matchOf(o, shoe, colour);
    if (matchedBy && o.extracted_price > 0) return { price: o.extracted_price, matchedBy };
  }
  return { reason: 'not sure it is the same shoe' };
}

/** What we may still ask today. days: the day files, with day.google.searches. */
export function budgetFor(days, date, plan) {
  const spent = (n) => days.filter((d) => d.date <= date && daysBetween(d.date, date) < n).reduce((a, d) => a + (d.google?.searches || 0), 0);
  const month = days.filter((d) => d.date.slice(0, 7) === date.slice(0, 7)).reduce((a, d) => a + (d.google?.searches || 0), 0);
  return { today: spent(1), week: spent(7), month, left: Math.max(0, Math.min(plan.mostPerDay - spent(1), plan.mostPerWeek - spent(7), plan.mostPerMonth - month)) };
}

/** Reads one shoe at both stores with one or two searches. */
export async function readShoe(shoe, colour, stores, ask) {
  const first = await ask({ engine: 'google_shopping', q: `${shoe.brand} ${shoe.code}`, gl: 'us', hl: 'en', location: 'United States' });
  if (!first.json) return { problem: first.problem || null, stop: first.stop, prices: Object.fromEntries(stores.map((s) => [s.id, { reason: 'Google shows no offer' }])) };
  if (!Array.isArray(first.json.shopping_results)) return { problem: 'Google service: the answer looks different now.' };
  const results = first.json.shopping_results;
  // the first list names one seller per product; the link to the shop itself is only in the store list of the product
  const pick = results.find((r) => matchOf({ title: r.title, link: r.link }, shoe, colour) && stores.some((s) => String(r.source ?? '').toLowerCase().startsWith(s.name.toLowerCase())))
    ?? results.find((r) => matchOf({ title: r.title, link: r.link }, shoe, colour) && (r.multiple_sources || r.immersive_product_page_token));
  if (!pick?.immersive_product_page_token) return { prices: Object.fromEntries(stores.map((s) => [s.id, { reason: 'no clear match on Google' }])) };
  const second = await ask({ engine: 'google_immersive_product', page_token: pick.immersive_product_page_token, more_stores: 'true' });
  if (!second.json) return { problem: second.problem || 'Google service: no store list.', stop: second.stop };
  const offers = second.json.product_results?.stores;
  if (!Array.isArray(offers)) return { problem: 'Google service: the answer looks different now.' };
  return { prices: Object.fromEntries(stores.map((s) => [s.id, priceFrom(offers, s, shoe, colour)])) };
}

/** One trends search: { weeks: [{ from, values: { af1: 80 } }], tooFew: ['v5rnr'] }. */
export function readTrends(json, names) {
  const list = json?.interest_over_time?.timeline_data;
  if (!Array.isArray(list) || !list.length) return null;
  const ids = Object.keys(names);
  const weeks = list.filter((w) => !w.partial_data).map((w) => ({ from: new Date(Number(w.timestamp) * 1000).toISOString().slice(0, 10), values: Object.fromEntries(ids.map((id) => [id, w.values?.find((v) => v.query === names[id])?.extracted_value ?? null])) }));
  return { weeks, tooFew: ids.filter((id) => weeks.filter((w) => w.values[id] > 0).length * 2 < weeks.length) };
}
/** Puts both searches on one scale: Air Force 1 is in both. */
export function joinTrends(one, two) {
  const total = (t) => t.weeks.reduce((a, w) => a + (w.values.af1 || 0), 0);
  const k = total(two) ? total(one) / total(two) : null;
  if (!k) return null;
  const other = new Map(two.weeks.map((w) => [w.from, w.values]));
  return { weeks: one.weeks.map((w) => ({ from: w.from, values: { ...w.values, ...Object.fromEntries(Object.entries(other.get(w.from) || {}).filter(([id]) => id !== 'af1').map(([id, v]) => [id, v === null ? null : Math.round(v * k * 10) / 10])) } })), tooFew: [...new Set([...one.tooFew, ...two.tooFew])].filter((id) => id !== 'af1') };
}

const lastWith = (days, date, has) => [...days].reverse().find((d) => d.date <= date && has(d.google || {}));

/**
 * Everything of one day. Returns the day's part for the day file, or null when there is nothing to do.
 * Trial first: only when a store gives a sure price for at least 3 of 5 shoes, all shoes are read on the plan's rhythm.
 */
export async function visitGoogle({ days, date, shoes, colours, config, key, now = () => new Date().toISOString(), ask = (p) => askSerpApi(p, { key }), log = () => {} }) {
  if (!key) return { connected: false };
  const plan = config.plans[config.plan];
  const budget = budgetFor(days, date, plan);
  const today = days.find((d) => d.date === date)?.google;
  const out = { connected: true, readAt: now(), searches: 0 };
  let left = budget.left, stop = null;
  const search = async (params) => {
    if (left <= 0) return { problem: 'Our own limit of searches was reached.', stop: true };
    left--; out.searches++;
    const res = await ask(params);
    if (res.problem) log(res.problem);
    if (res.stop) stop = res.problem;
    return res;
  };

  // Google Trends: two searches a week
  const lastTrends = lastWith(days, date, (g) => g.trends?.status === 'ok');
  if (!lastTrends || daysBetween(lastTrends.date, date) >= config.trends.everyDays) {
    const parts = [];
    for (const names of config.trends.searches) {
      const res = stop ? {} : await search({ engine: 'google_trends', q: Object.values(names).join(','), geo: 'US', date: 'today 12-m', data_type: 'TIMESERIES' });
      parts.push(res.json ? readTrends(res.json, names) : null);
    }
    const joined = parts.every(Boolean) ? joinTrends(...parts) : null;
    out.trends = joined ? { status: 'ok', readAt: now(), ...joined } : { status: 'error', readAt: now(), reason: stop || 'Google Trends gave no answer we can use.' };
  }

  // the trial, once
  let trial = lastWith(days, date, (g) => g.trial?.done)?.google.trial || null;
  if (!trial && !stop) {
    const before = out.searches, mine = [];
    let broken = null;
    for (const code of config.trial.codes) {
      if (stop || out.searches - before + 2 > config.trial.mostSearches) break;
      const shoe = shoes.find((s) => s.code === code);
      const r = await readShoe(shoe, colours[code], config.stores, search);
      if (r.problem) { broken = r.problem; continue; }
      mine.push({ code, prices: r.prices });
    }
    const sure = Object.fromEntries(config.stores.map((s) => [s.id, mine.filter((m) => m.prices[s.id].price).length]));
    trial = { done: !broken && mine.length === config.trial.codes.length, date, searches: out.searches - before, sure, of: config.trial.codes.length, ...(broken && { reason: broken }) };
    out.trial = trial;
  }

  // the regular round, for the stores that passed; the shoe that waited longest comes first
  const open = trial?.done ? config.stores.filter((s) => trial.sure[s.id] >= config.trial.needSure) : [];
  if (open.length && !stop) {
    const last = (code) => lastWith(days, date, (g) => g.prices?.[code])?.date || '';
    const due = shoes.filter((s) => !last(s.code) || daysBetween(last(s.code), date) >= plan.everyDays).sort((a, b) => (last(a.code) < last(b.code) ? -1 : 1));
    out.prices = {};
    for (const shoe of due) {
      if (stop || left < 2) break;
      const r = await readShoe(shoe, colours[shoe.code], open, search);
      if (!r.problem) out.prices[shoe.code] = { readAt: now(), ...r.prices };
    }
  }
  if (stop) out.reason = stop;
  if (!out.searches) return today?.connected ? null : out;
  return out;
}
/** Two runs on one day: searches are added, newer parts win. */
export const mergeGoogle = (day, more) => {
  if (!day?.connected) return more;
  if (!more.connected || day.readAt === more.readAt) return day;
  return { ...day, ...more, searches: (day.searches || 0) + (more.searches || 0), prices: day.prices || more.prices ? { ...day.prices, ...more.prices } : undefined };
};
