// Puts the extra sources into the day file and makes their dashboard files. They are never mixed with the shelf numbers.
import { daysBetween } from './dates.mjs';
import { mergeGoogle } from './google.mjs';

export const LABEL_STORES = ['footlocker', 'champs'];
export const TWICE = ['CW2288-111', 'CD6404-107', 'IQ5495-005']; // opened twice, once, to see if a label stays the same
export const ALARM_DAYS = 3; // the alarm goes off after 3 bad days in a row
export const labelRead = (r) => ['ok', 'not_shown', 'not_listed'].includes(r?.status);

/** Adds .run/outside.json to its day. A good reading is never replaced. Doing it twice changes nothing. */
export function mergeOutside(day, more) {
  if (more.labels) {
    const l = (day.labels ||= { rows: {} });
    for (const [k, r] of Object.entries(more.labels.rows)) if (!labelRead(l.rows[k])) l.rows[k] = r;
    if (more.labels.again) l.again ||= more.labels.again;
  }
  for (const [store, o] of Object.entries(more.offers || {})) { day.offers ||= {}; if (day.offers[store]?.status !== 'ok') day.offers[store] = o; }
  if (more.results && day.results?.status !== 'ok') day.results = more.results;
  if (more.google) day.google = mergeGoogle(day.google, more.google);
  return day;
}

const badDays = (days, since, bad) => { let n = 0; for (const d of [...days].reverse()) { if (d.date < since || !bad(d)) break; n++; } return n; };

export function buildOutside({ days, stores, now, googleStores = [], plan = null }) {
  days = [...days].sort((a, b) => (a.date < b.date ? -1 : 1));
  const today = days.at(-1);
  const date = today?.date || null;
  const files = {}, health = {};
  const report = (id, name, { ok, bad, lastGoodAt, message, ...rest }) => { health[id] = { name, ok, badDays: bad, alarm: bad >= ALARM_DAYS, lastGoodAt: lastGoodAt || null, message, ...rest }; };

  // --- shopper labels ---
  const withLabels = days.filter((d) => d.labels);
  const rows = withLabels.flatMap((d) => Object.entries(d.labels.rows).map(([k, r]) => { const [code, store] = k.split('|'); return [d.date, code, store, r.status, r.bought?.count ?? null, r.cart?.count ?? null, (r.bought?.doubtful ? 1 : 0) + (r.cart?.doubtful ? 2 : 0)]; }));
  const twice = withLabels.find((d) => d.labels.again);
  files['labels.json'] = {
    updatedAt: now, startedOn: withLabels[0]?.date || null, date: withLabels.at(-1)?.date || null,
    note: "The store's own labels, such as \"purchased in the last 7 days\". Not sales, and never added up. No label means the store shows none; it is not zero. doubtful: 1 = the bought number, 2 = the cart number, 3 = both: number and words did not agree.",
    columns: ['date', 'code', 'store', 'status', 'bought', 'cart', 'doubtful'], rows,
    latest: Object.fromEntries(Object.entries(withLabels.at(-1)?.labels.rows || {}).map(([k, r]) => [k, { status: r.status, readAt: r.readAt || null, url: r.url, reason: r.reason, bought: r.bought && { words: r.bought.words, why: r.bought.why }, cart: r.cart && { words: r.cart.words, why: r.cart.why } }])),
    twice: twice ? { date: twice.date, rows: Object.entries(twice.labels.again).map(([k, r]) => { const f = twice.labels.rows[k] || {}; return { key: k, first: { bought: f.bought?.count ?? null, cart: f.cart?.count ?? null, readAt: f.readAt }, second: { bought: r.bought?.count ?? null, cart: r.cart?.count ?? null, readAt: r.readAt, status: r.status } }; }) } : null,
  };
  const got = (d) => Object.values(d.labels?.rows || {}).filter(labelRead).length;
  const asked = (d) => Object.keys(d.labels?.rows || {}).length;
  const labelsBad = (d) => !asked(d) || got(d) / asked(d) < 0.8;
  const shown = Object.values(today?.labels?.rows || {}).filter((r) => r.status === 'ok').length;
  if (withLabels.length) report('labels', 'Shopper labels', { ok: !labelsBad(today), bad: badDays(days, withLabels[0].date, labelsBad), lastGoodAt: withLabels.flatMap((d) => Object.values(d.labels.rows).filter(labelRead).map((r) => r.readAt)).filter(Boolean).sort().at(-1), received: got(today), expected: asked(today), message: today.labels ? `${got(today)} of ${asked(today)} shoe pages answered. ${shown} show a label today.` : 'Not read today.' });

  // --- coupons and offers ---
  const withOffers = days.filter((d) => d.offers);
  const lastOffer = (id) => [...withOffers].reverse().find((d) => d.offers[id]?.status === 'ok');
  files['coupons.json'] = {
    updatedAt: now, date,
    note: "Today's general offer in the store's own words. Offers that need an email, a text sign-up or a personal account are left out. Shelf prices and discounts never change because of a code.",
    offers: Object.fromEntries(stores.map((s) => { const o = today?.offers?.[s.id], good = lastOffer(s.id); return [s.id, { ...(o || { status: 'not_read' }), ...(o?.status !== 'ok' && good && { lastGood: { date: good.date, words: good.offers[s.id].offers[0]?.words ?? null } }) }]; })),
  };
  const offersOk = (d) => stores.filter((s) => d.offers?.[s.id]?.status === 'ok').length;
  const offersBad = (d) => offersOk(d) / stores.length < 0.6;
  if (withOffers.length) report('offers', 'Store offers', { ok: offersOk(today) === stores.length, bad: badDays(days, withOffers[0].date, offersBad), lastGoodAt: withOffers.flatMap((d) => Object.values(d.offers).filter((o) => o.status === 'ok').map((o) => o.readAt)).sort().at(-1), received: offersOk(today), expected: stores.length, message: today.offers ? `${offersOk(today)} of ${stores.length} offer pages answered.` : 'Not read today.' });

  // --- Nike's official results: looked at once a week ---
  const withResults = days.filter((d) => d.results);
  const res = withResults.at(-1)?.results || null;
  const goodRes = [...withResults].reverse().find((d) => d.results.status === 'ok')?.results || null;
  files['nike-results.json'] = { updatedAt: now, status: res?.status || 'not_read', checkedAt: goodRes?.checkedAt || null, source: 'https://investors.nike.com/news-events/press-releases', note: 'Three months against the same three months a year earlier, in millions of dollars, as printed by Nike. Nike publishes no sales per shoe. A row without a number is not printed in that release.', warning: res && res.status !== 'ok' ? res.reason : null, quarters: res?.quarters || [] };
  if (withResults.length) report('results', "Nike's official results", { ok: res.status === 'ok', bad: badDays(days.filter((d) => d.results || d.date > (goodRes?.checkedAt || '').slice(0, 10)), withResults[0].date, (d) => d.results?.status !== 'ok' && daysBetween((goodRes?.checkedAt || withResults[0].date).slice(0, 10), d.date) > 8), lastGoodAt: goodRes?.checkedAt, message: res.status === 'ok' ? `Newest: 3 months to ${new Date(`${res.quarters[0]?.end}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}. Looked at once a week.` : `Could not be checked. The old numbers stay. ${res.reason}` });

  // --- Google: only with a key ---
  const google = days.filter((d) => d.google?.connected);
  const connected = !!today?.google?.connected || (!!google.length && !today?.google);
  const trends = [...google].reverse().find((d) => d.google.trends?.status === 'ok');
  const trial = [...google].reverse().find((d) => d.google.trial)?.google.trial || null;
  const prices = {};
  for (const d of google) for (const [code, p] of Object.entries(d.google.prices || {})) for (const s of googleStores) if (p[s.id]) prices[`${code}|${s.id}`] = { date: d.date, ...p[s.id] };
  const month = date ? days.filter((d) => d.date.slice(0, 7) === date.slice(0, 7)).reduce((a, d) => a + (d.google?.searches || 0), 0) : 0;
  const week = date ? days.filter((d) => daysBetween(d.date, date) < 7).reduce((a, d) => a + (d.google?.searches || 0), 0) : 0;
  files['google.json'] = {
    updatedAt: now, connected, note: 'Prices of JD Sports and Finish Line as Google Shopping shows them. No sizes and no stock. Shown apart, never in an average or a trend.',
    stores: googleStores.map((s) => ({ id: s.id, name: s.name, status: !connected ? 'not_connected' : !trial?.done ? 'trial' : trial.sure[s.id] >= 3 ? 'ok' : 'not_available', sure: trial?.sure?.[s.id] ?? null })),
    trial, prices, searches: { week, month, ...(plan && { mostPerWeek: plan.mostPerWeek, mostPerMonth: plan.mostPerMonth }) },
    trends: trends ? { date: trends.date, weeks: trends.google.trends.weeks, tooFew: trends.google.trends.tooFew } : null,
  };
  const googleBad = (d) => !!d.google?.connected && (!!d.google.reason || d.google.trends?.status === 'error');
  report('google', 'Google prices and searches', { ok: connected ? !googleBad(today) : null, bad: connected ? badDays(days, google[0]?.date || date, googleBad) : 0, lastGoodAt: google.filter((d) => !googleBad(d)).at(-1)?.google.readAt, connected, message: connected ? today.google?.reason || `${week} searches in the last 7 days, ${month} this month.` : 'Not connected.' });
  return { files, health };
}
