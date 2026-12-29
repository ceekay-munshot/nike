// Google Shopping and Google Trends through SerpApi. Runs only with the GitHub secret SERPAPI_KEY.
// An answer that looks different is an error, never "not available" and never a price.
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

const KIDS = ['kids', 'kid', 'toddler', 'toddlers', 'infant', 'baby', 'boys', 'girls', 'youth', 'junior', 'juniors', 'preschool', 'gs', 'td', 'ps'];
const WOMEN = ['women', 'womens', 'wmns', 'ladies'];
const has = (text, list) => words(text).some((w) => list.includes(w));
const modelOf = (shoe) => shoe.name.replace(/'[^']*'/g, '').trim();
const isShoeCode = (w) => /^(?=.*\d)[A-Z0-9]{5,9}$/i.test(w);

/** Does this title clearly mean our shoe? The exact style code, or the model and every word of the colour. */
export function matchOf(offer, shoe, colour) {
  if (flat(offer.title).includes(flat(shoe.code))) return 'style code';
  const have = new Set(words(offer.title)), tones = [...new Set(words(colour))];
  if (!tones.length || has(offer.title, KIDS) || has(offer.title, WOMEN)) return null;
  return [...words(modelOf(shoe)), ...tones].every((w) => have.has(w)) ? 'model and colour' : null;
}

/** The style code a shop page address shows: { style: 'HJ5228', colour: '001' }, or null. Seen shapes: /prod123/HJ5228/001, ?styleId=HJ5228&colorId=001, /HJ5228-001. */
export function codeInAddress(link) {
  let url; try { url = new URL(link); } catch { return null; }
  const get = (name) => [...url.searchParams].find(([k]) => k.toLowerCase() === name)?.[1];
  if (get('styleid')) return { style: get('styleid').toUpperCase(), colour: (get('colorid') || '').toUpperCase() };
  const parts = url.pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  const whole = parts.find((x) => /^[A-Z0-9]{5,8}[-_]\d{3}$/i.test(x));
  if (whole) { const [style, colour] = whole.toUpperCase().split(/[-_]/); return { style, colour }; }
  const at = parts.findIndex((x, i) => isShoeCode(x) && !/^prod\d+$/i.test(x) && (i === parts.length - 1 || (i === parts.length - 2 && /^[A-Z0-9]{2,4}$/i.test(parts[i + 1]))));
  return at < 0 ? null : { style: parts[at].toUpperCase(), colour: (parts[at + 1] || '').toUpperCase() };
}
/** 'ours', 'other', 'half' (our style, but no colour shown) or 'none'. A code without a colour part, such as B75806, needs only the style. */
function addressSays(shown, shoe) {
  if (!shown) return 'none';
  const [style, colour] = shoe.code.toUpperCase().split('-');
  if (shown.style === flat(shoe.code).toUpperCase()) return 'ours';
  if (shown.style !== style) return 'other';
  return !colour || shown.colour === colour ? 'ours' : shown.colour ? 'other' : 'half';
}

/** One line of a store list, judged strictly: { ok: true, matchedBy } or { ok: false, reason }. */
export function judge(offer, store, shoe, colour) {
  const no = (reason) => ({ ok: false, reason });
  const name = String(offer.name ?? '').trim();
  if (name.toLowerCase() !== store.name.toLowerCase()) return no(`seller is not exactly ${store.name}`);
  const host = hostOf(offer.link);
  if (host !== store.host && !host.endsWith(`.${store.host}`)) return no(host ? `the link goes to ${host}, not to ${store.host}` : 'no link to the shop');
  if (has(offer.title, KIDS) || has(new URL(offer.link).pathname, KIDS)) return no("a kids' shoe");
  const shown = codeInAddress(offer.link), says = addressSays(shown, shoe);
  if (says === 'other') return no(`the page address shows another code: ${[shown.style, shown.colour].filter(Boolean).join('-')}`);
  const matchedBy = says === 'ours' ? 'style code in the page address' : matchOf(offer, shoe, colour);
  if (!matchedBy) return no(`not sure: the page address shows ${says === 'half' ? `only ${shown.style}, without the colour` : 'no code'}, and the title has not our code, nor the model with every colour word`);
  return offer.extracted_price > 0 ? { ok: true, matchedBy } : no('no price');
}
/** The price of one store out of the store list: { price, matchedBy, link } or { reason }. */
export function priceFrom(offers, store, shoe, colour) {
  const mine = offers.filter((o) => String(o.name ?? '').trim().toLowerCase() === store.name.toLowerCase()).map((o) => ({ o, j: judge(o, store, shoe, colour) }));
  const best = mine.filter((x) => x.j.ok).sort((a, b) => a.o.extracted_price - b.o.extracted_price)[0];
  if (best) return { price: best.o.extracted_price, matchedBy: best.j.matchedBy, link: cleanLink(best.o.link) };
  return { reason: mine[0]?.j.reason ?? 'not in the list of sellers' };
}

/** A link without tracking words. Links of the search service itself are never kept, because they can hold the key. */
export function cleanLink(link) {
  let url; try { url = new URL(link); } catch { return null; }
  if (/(^|\.)serpapi\.com$/.test(url.hostname)) return null;
  const keep = [...url.searchParams].filter(([k]) => ['styleid', 'colorid'].includes(k.toLowerCase()));
  return `${url.origin}${url.pathname}${keep.length ? `?${new URLSearchParams(keep)}` : ''}`;
}

/**
 * Which products of a list are worth opening, best first. The title must have the model words and must not be for kids or women.
 * Order: sold by one of our two stores, then several sellers. Our style code in the title and the colour words are only a bonus.
 * A product with one other seller is never opened: on 29 Dec 2026 all ten of those held only that seller (Poshmark, eBay ...).
 */
export function choose(results, stores, shoe, colour) {
  const model = words(modelOf(shoe)).filter((w) => w !== '07'), tones = [...new Set(words(colour))];
  const heights = ['high', 'mid'].filter((w) => !words(shoe.name).includes(w));
  const fits = (t) => (model.every((w) => words(t).includes(w)) || flat(t).includes(model.join(''))) && !has(t, [...KIDS, ...WOMEN, ...heights]);
  return results.map((r, i) => ({ r, i, ours: soldByUs(r, stores), code: flat(r.title).includes(flat(shoe.code)), tones: tones.filter((w) => words(r.title).includes(w)).length }))
    .filter(({ r, ours }) => r.immersive_product_page_token && (ours || r.multiple_sources) && fits(r.title)).sort((a, b) => b.ours - a.ours || b.code - a.code || b.tones - a.tones || a.i - b.i);
}
const soldByUs = (r, stores) => stores.some((s) => String(r.source ?? '').trim().toLowerCase() === s.name.toLowerCase());

/** What we may still ask today. days: the day files, with day.google.searches. */
export function budgetFor(days, date, plan) {
  const spent = (n) => days.filter((d) => d.date <= date && daysBetween(d.date, date) < n).reduce((a, d) => a + (d.google?.searches || 0), 0);
  const month = days.filter((d) => d.date.slice(0, 7) === date.slice(0, 7)).reduce((a, d) => a + (d.google?.searches || 0), 0);
  return { today: spent(1), week: spent(7), month, left: Math.max(0, Math.min(plan.mostPerDay - spent(1), plan.mostPerWeek - spent(7), plan.mostPerMonth - month)) };
}

/**
 * The two questions for one shoe. Never with the style code: Google then answers with resellers who write codes in their titles.
 * The second one names our stores, so "not available" also means: not even when we ask for them by name.
 */
export const questionsFor = (shoe, colour, stores) => {
  const name = `${shoe.brand} Men's ${modelOf(shoe).replace(new RegExp(`^${shoe.brand} `, 'i'), '')}`;
  return [`${name} ${[...new Set(String(colour ?? '').split('/'))].slice(0, 3).join(' ')}`.trim(), `${name} ${stores.map((s) => s.name).join(' ')}`];
};
/**
 * Reads one shoe: one question and one product, and once more with the second question when there is no sure price of our stores yet.
 * At most 4 searches. Returns { prices, answer } or { problem, answer }. answer = what Google really said, for data/google-trial.json.
 */
export async function readShoe(shoe, colour, stores, ask) {
  const answer = { questions: [], opened: [] }, seen = new Set();
  let prices = null, listed = false;
  for (const asked of questionsFor(shoe, colour, stores)) {
    const first = await ask({ engine: 'google_shopping', q: asked, gl: 'us', hl: 'en', location: 'United States' });
    if (first.empty) { answer.questions.push({ asked, productsInAll: 0 }); continue; }
    if (!first.json) { if (prices) break; return { problem: first.problem || 'Google service: no answer.', answer }; }
    const results = [first.json.shopping_results, ...(first.json.categorized_shopping_results || []).map((c) => c.shopping_results)].filter(Array.isArray).flat();
    if (!results.some((r) => r.title && r.source)) { if (prices) break; return { problem: `Google service: the product list looks different now. It holds: ${Object.keys(first.json).join(', ')}.`, answer }; }
    const short = (r) => ({ title: r.title ?? null, seller: r.source ?? null, price: r.extracted_price ?? r.price ?? null, severalSellers: !!r.multiple_sources });
    answer.questions.push({ asked, productsInAll: results.length, products: results.slice(0, 10).map(short), soldByOurStores: results.map((r, i) => ({ place: i + 1, ...short(r) })).filter((x) => soldByUs({ source: x.seller }, stores)) });
    listed = true;
    const pick = choose(results, stores, shoe, colour).find((x) => !seen.has(`${x.r.title}|${x.r.source}`));
    if (!pick) continue;
    seen.add(`${pick.r.title}|${pick.r.source}`);
    const got = await ask({ engine: 'google_immersive_product', page_token: pick.r.immersive_product_page_token, more_stores: 'true' });
    const offers = got.json?.product_results?.stores;
    if (!Array.isArray(offers) || !offers.some((o) => o.name && o.link)) {
      if (prices) break; // the first product was read well, so its answer stands
      return { problem: got.json ? `Google service: the list of sellers looks different now. It holds: ${Object.keys(got.json.product_results ?? got.json).join(', ')}.` : got.problem || 'Google service: no list of sellers.', answer };
    }
    const why = (o) => { const s = stores.find((x) => x.name.toLowerCase() === String(o.name ?? '').trim().toLowerCase()); return s ? judge(o, s, shoe, colour) : { ok: false, reason: 'another seller' }; };
    answer.opened.push({ title: pick.r.title, seller: pick.r.source ?? null, chosenBecause: pick.ours ? 'sold by one of our two stores' : 'several sellers', moreSellersOnNextPage: !!got.json.product_results.stores_next_page_token,
      sellers: offers.map((o) => { const j = why(o); return { seller: o.name ?? null, title: o.title ?? null, link: cleanLink(o.link), price: o.extracted_price ?? null, accepted: j.ok, why: j.ok ? j.matchedBy : j.reason }; }) });
    const now = Object.fromEntries(stores.map((s) => [s.id, priceFrom(offers, s, shoe, colour)]));
    // a refused offer says more than "not in the list", so the clearer reason stays
    prices = prices ? Object.fromEntries(stores.map((s) => [s.id, now[s.id].price || prices[s.id].reason === 'not in the list of sellers' ? now[s.id] : prices[s.id]])) : now;
    if (stores.some((s) => prices[s.id].price)) break;
  }
  return { prices: prices ?? Object.fromEntries(stores.map((s) => [s.id, { reason: listed ? 'no product of this store and none with several sellers' : 'Google shows no offer' }])), answer };
}

/** One trends search: { weeks: [{ from, values: { af1: 80 } }], tooFew: ['v5rnr'] }. */
export function readTrends(json, names) {
  const list = json?.interest_over_time?.timeline_data;
  if (!Array.isArray(list) || !list.length) return null;
  const ids = Object.keys(names), same = (a, b) => String(a ?? '').trim().toLowerCase() === b.toLowerCase();
  if (!ids.every((id) => list.some((w) => w.values?.some((v) => same(v.query, names[id]))))) return null; // a name we asked for is missing: not readable
  const weeks = list.filter((w) => !w.partial_data).map((w) => ({ from: new Date(Number(w.timestamp) * 1000).toISOString().slice(0, 10), values: Object.fromEntries(ids.map((id) => [id, w.values?.find((v) => same(v.query, names[id]))?.extracted_value ?? null])) }));
  return { weeks, tooFew: ids.filter((id) => weeks.filter((w) => w.values[id] > 0).length * 2 < weeks.length) };
}
/** Puts both searches on one scale: Air Force 1 is in both. */
export function joinTrends(one, two) {
  const total = (t) => t.weeks.reduce((a, w) => a + (w.values.af1 || 0), 0);
  const k = total(two) ? total(one) / total(two) : null;
  if (!k) return null;
  const other = new Map(two.weeks.map((w) => [w.from, w.values]));
  return { scale: k, weeks: one.weeks.map((w) => ({ from: w.from, values: { ...w.values, ...Object.fromEntries(Object.entries(other.get(w.from) || {}).filter(([id]) => id !== 'af1').map(([id, v]) => [id, v === null ? null : Math.round(v * k * 10) / 10])) } })), tooFew: [...new Set([...one.tooFew, ...two.tooFew])].filter((id) => id !== 'af1') };
}

const lastWith = (days, date, has) => [...days].reverse().find((d) => d.date <= date && has(d.google || {}));

/** The rules of the trial. Raise it when they change: the trial then runs once more. 1 = the first rules, which asked for the colour in the title.
 * 2 = asked with the style code: Google answered with resellers, so no list with several sellers was opened. 3 = asks with model and colour, then with the store names. */
export const TRIAL_VERSION = 3;
const trialOf = (days, date) => lastWith(days, date, (g) => g.trial?.done && g.trial.version === TRIAL_VERSION)?.google.trial || null;
/** A trial that broke off half way goes on with the shoes that are still missing. */
const halfTrial = (days, date) => lastWith(days, date, (g) => g.trial && !g.trial.done && g.trial.version === TRIAL_VERSION)?.google.trial || null;
const trendsDue = (days, date, config) => { const last = lastWith(days, date, (g) => g.trends?.status === 'ok'); return !last || daysBetween(last.date, date) >= config.trends.everyDays; };
const passed = (trial, config) => (trial?.done ? config.stores.filter((s) => trial.sure[s.id] >= config.trial.needSure) : []);
const lastPrice = (days, date, code) => lastWith(days, date, (g) => g.prices?.[code])?.date || '';
const pricesDue = (days, date, shoes, plan) => shoes.filter((s) => { const last = lastPrice(days, date, s.code); return !last || daysBetween(last, date) >= plan.everyDays; });

export const GOOGLE_TRIES = 2; // a day: one try and one more, however many runs start
/** Is there something to ask today, inside the limits? Only useful with a key. */
export function googleDue({ days, date, shoes, config }) {
  const today = days.find((d) => d.date === date)?.google, plan = config.plans[config.plan];
  if (!today?.connected) return true; // the first run of the day with a key
  if ((today.tries || 0) >= GOOGLE_TRIES || budgetFor(days, date, plan).left < 2) return false; // one shoe needs two searches
  const trial = trialOf(days, date);
  return trendsDue(days, date, config) || !trial || (passed(trial, config).length > 0 && pricesDue(days, date, shoes, plan).length > 0);
}

/**
 * Everything of one day. Returns the day's part for the day file, or null when there is nothing to do.
 * Trial first: only when a store gives a sure price for at least 3 of 5 shoes, all shoes are read on the plan's rhythm.
 */
export async function visitGoogle({ days, date, shoes, colours, config, key, now = () => new Date().toISOString(), ask = (p) => askSerpApi(p, { key }), log = () => {}, progress = () => {} }) {
  if (!key) return { connected: false };
  const plan = config.plans[config.plan];
  const budget = budgetFor(days, date, plan);
  if (!googleDue({ days, date, shoes, config })) return null;
  const out = { connected: true, readAt: now(), searches: 0 };
  let left = budget.left, stop = null;
  const search = async (params) => {
    if (left <= 0) return { problem: 'Our own limit of searches was reached.', stop: true };
    left--; out.searches++;
    progress({ connected: true, readAt: out.readAt, searches: out.searches, tries: 1 }); // a run that is cut off still counts its searches
    const res = await ask(params);
    if (res.problem) log(res.problem);
    if (res.stop) stop = res.problem;
    return res;
  };

  // Google Trends: two searches a week
  if (trendsDue(days, date, config)) {
    const parts = [];
    for (const names of config.trends.searches) {
      const res = stop ? {} : await search({ engine: 'google_trends', q: Object.values(names).join(','), geo: 'US', date: 'today 12-m', data_type: 'TIMESERIES' });
      parts.push(res.json ? readTrends(res.json, names) : null);
    }
    const joined = parts.every(Boolean) ? joinTrends(...parts) : null;
    log(joined ? `Google Trends: ${joined.weeks.length} weeks, both searches on one scale (second search times ${Math.round(joined.scale * 100) / 100}).` : 'Google Trends: no answer we can use.');
    out.trends = joined ? { status: 'ok', readAt: now(), ...joined } : { status: 'error', readAt: now(), reason: stop || 'Google Trends gave no answer we can use.' };
  }

  // the trial, once for each version of its rules. It is final only when every answer could be read.
  let trial = trialOf(days, date);
  const asked = [];
  if (!trial && !stop) {
    const half = halfTrial(days, date), before = out.searches, spent = half?.searches || 0, mine = { ...half?.shoes }, answers = {};
    let broken = null;
    for (const code of config.trial.codes.filter((c) => !mine[c])) {
      if (stop || left < 2 || spent + out.searches - before + 4 > config.trial.mostSearches) { broken ??= stop || 'Our own limit of searches was reached.'; break; }
      const r = await readShoe(shoes.find((s) => s.code === code), colours[code], config.stores, search);
      answers[code] = { ...r.answer, ...(r.problem ? { problem: r.problem } : { result: r.prices }) };
      if (r.problem) { broken = r.problem; continue; }
      mine[code] = r.prices; asked.push(code);
      log(`Trial ${code}: ${config.stores.map((s) => `${s.name} ${r.prices[s.id].price ? `$${r.prices[s.id].price}` : r.prices[s.id].reason}`).join(' | ')}`);
    }
    const all = config.trial.codes.every((c) => mine[c]);
    if (all && !half && !Object.values(answers).some((x) => x.questions.some((q) => q.productsInAll))) broken = 'Google showed no product for any shoe.';
    const sure = Object.fromEntries(config.stores.map((s) => [s.id, Object.values(mine).filter((p) => p[s.id].price).length]));
    trial = { version: TRIAL_VERSION, done: all && !broken, date, searches: spent + out.searches - before, sure, of: config.trial.codes.length, shoes: all && broken ? {} : mine, ...(broken && { reason: broken }) };
    out.trial = trial;
    out.answers = { version: TRIAL_VERSION, date, readAt: now(), about: 'What Google really answered in the trial, and why each price was accepted or refused. Prices only as Google shows them.', shoes: answers };
    if (JSON.stringify(out.answers).includes(key)) out.answers = { version: TRIAL_VERSION, date, about: 'Not saved: the answer held something secret.', shoes: {} };
  }

  // the regular round, for the stores that passed; the shoe that waited longest comes first
  const open = passed(trial, config);
  if (open.length && !stop) {
    out.prices = {};
    // the trial of this run already read its shoes by the same rules
    for (const code of asked) out.prices[code] = { readAt: now(), ...Object.fromEntries(open.map((s) => [s.id, trial.shoes[code][s.id]])) };
    const due = pricesDue(days, date, shoes, plan).filter((s) => !out.prices[s.code]).sort((a, b) => (lastPrice(days, date, a.code) < lastPrice(days, date, b.code) ? -1 : 1));
    for (const shoe of due) {
      if (stop || left < 2) break;
      const r = await readShoe(shoe, colours[shoe.code], open, search);
      if (!r.problem) out.prices[shoe.code] = { readAt: now(), ...r.prices };
    }
  }
  if (stop) out.reason = stop;
  out.tries = out.searches ? 1 : 0;
  return out;
}
/** Two runs on one day: searches are added, newer parts win. */
export const mergeGoogle = (day, more) => {
  if (!day?.connected) return more;
  if (!more.connected || day.readAt === more.readAt) return day;
  return { ...day, ...more, reason: more.reason, searches: (day.searches || 0) + (more.searches || 0), tries: (day.tries || 0) + (more.tries || 0), prices: day.prices || more.prices ? { ...day.prices, ...more.prices } : undefined };
};
