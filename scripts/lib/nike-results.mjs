// Nike's official quarterly results, read from the press releases on investors.nike.com. Nike publishes no sales per shoe.
// A number is saved only when it agrees with the percentage that Nike prints beside it.
import { daysBetween, easternDate } from './dates.mjs';

export const RESULTS_SITE = { id: 'investors', name: 'investors.nike.com', origin: 'https://investors.nike.com' };
export const LIST_PATH = '/news-events/press-releases';

const clean = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim();
const plain = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ');

/** The results releases on the list page, newest first: [{ id, path, year, quarter }]. */
export function resultsReleases(html) {
  const found = new Map();
  for (const m of html.matchAll(/\/news-events\/press-releases\/detail\/(\d+)\/([a-z0-9-]*reports-fiscal-(\d{4})-(first|second|third|fourth)-quarter[a-z0-9-]*)/gi)) if (!found.has(m[1])) found.set(m[1], { id: Number(m[1]), path: m[0], year: Number(m[3]), quarter: m[4].toLowerCase() });
  return [...found.values()].sort((a, b) => b.id - a.id);
}

/** Every table as rows of cells. "$", "%" and ")" stand in cells of their own on this page, so they are joined again. */
export function tablesOf(html) {
  return [...plain(html).matchAll(/<table[\s\S]*?<\/table>/gi)].map((t) => [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) => [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => clean(c[1])).filter((c) => c && c !== '$' && c !== '%' && c !== ')')).filter((r) => r.length));
}
const number = (s) => { const t = String(s ?? '').replace(/[$,%\s]/g, ''); return /^\(?-?\d+(\.\d+)?\)?$/.test(t) ? Number(t.replace(/[()]/g, '')) * (t.startsWith('(') ? -1 : 1) : null; };
const isoDate = (s) => { const m = String(s).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; };

const ROWS = [
  { id: 'total', label: 'All of Nike', must: true, find: (r) => /^total nike, inc\. revenues$/i.test(r[0]) },
  { id: 'sportswear', label: 'Nike Sportswear', find: (r) => /^nike sportswear$/i.test(r[0]) || /^sportswear$/i.test(r[0]) },
  { id: 'jordan', label: 'Jordan Brand', find: (r) => /^jordan( brand)?$/i.test(r[0]) },
  { id: 'naFootwear', label: 'North America footwear', must: true, find: (r, before) => /^footwear$/i.test(r[0]) && before === 'North America' },
];

/**
 * One release: the three months against a year earlier, in millions of dollars, with the printed change.
 * Returns { problem } when a main row is missing or a row does not agree with its printed percentage.
 */
export function readRelease(html) {
  const text = plain(html);
  const out = { rows: [] };
  for (const want of ROWS) {
    let hit = null;
    for (const table of tablesOf(html)) {
      const head = table.find((r) => r.filter((c) => isoDate(c)).length >= 2);
      if (!head) continue;
      const [end, before] = head.map(isoDate).filter(Boolean);
      let region = null;
      for (const r of table) {
        if (r.length === 1) region = r[0];
        const [now, then, printed] = r.slice(1, 4).map(number);
        if (want.find(r, region) && now !== null && then !== null && printed !== null) { hit = { end, before, now, then, printed }; break; }
      }
      if (hit) break;
    }
    if (!hit && want.must) return { problem: `The row "${want.label}" was not found.` };
    if (!hit) { out.rows.push({ id: want.id, label: want.label, now: null, before: null, change: null }); continue; } // Nike does not print it every quarter
    const own = ((hit.now - hit.then) / hit.then) * 100;
    if (Math.abs(own - hit.printed) >= 1) return { problem: `"${want.label}": our own sum gives ${own.toFixed(1)}%, the page says ${hit.printed}%.` };
    if (out.end && (out.end !== hit.end || out.endBefore !== hit.before)) return { problem: 'The tables are about different periods.' };
    Object.assign(out, { end: hit.end, endBefore: hit.before });
    out.rows.push({ id: want.id, label: want.label, now: hit.now, before: hit.then, change: hit.printed });
  }
  // the digital number is only in a sentence, without an amount
  const m = clean(text).match(/(\d+) percent (increase|decrease) in NIKE Brand Digital/i);
  if (!m) return { problem: 'The sentence about Nike digital was not found.' };
  out.rows.push({ id: 'digital', label: 'Nike digital', now: null, before: null, change: Number(m[1]) * (m[2].toLowerCase() === 'decrease' ? -1 : 1) });
  return out;
}

const CHECK_EVERY = 7; // days
/** The list is looked at once a week, and again when the last look failed. Whole US days, so the first run of the day does it. */
export const resultsDue = (known, now = new Date()) => known?.status !== 'ok' || daysBetween(easternDate(known.checkedAt), easternDate(now)) >= CHECK_EVERY;
/**
 * known: { checkedAt, quarters: [...] } from the last check, or null. Reads the list once a week and only new releases.
 * If something looks different, the old numbers stay and a warning is given.
 */
export async function visitResults(visitor, known, now = new Date().toISOString()) {
  if (!resultsDue(known, now)) return null;
  const old = known?.quarters || [];
  const fail = (reason) => ({ status: 'error', checkedAt: now, reason, quarters: old });
  const open = async (path) => {
    const url = visitor.store.origin + path;
    const no = await visitor.mayVisit(url);
    if (no) return { reason: no.reason };
    const res = await visitor.raw(url);
    return res.status === 200 ? { text: res.text, url } : { reason: res.failure || `The site answered with code ${res.status}.` };
  };
  const list = await open(LIST_PATH);
  if (!list.text) return fail(list.reason);
  const releases = resultsReleases(list.text).slice(0, 2);
  if (!releases.length) return fail(old.length ? 'The list of releases looks different now.' : 'No results release was found on the list.');
  const quarters = [...old];
  for (const r of releases.filter((x) => !old.some((q) => q.release === x.id))) {
    const page = await open(r.path);
    const got = page.text ? readRelease(page.text) : { problem: page.reason };
    if (got.problem) return fail(got.problem);
    quarters.push({ release: r.id, url: page.url, fiscal: `${r.quarter} quarter of fiscal ${r.year}`, ...got });
  }
  quarters.sort((a, b) => (a.end < b.end ? 1 : -1));
  return { status: 'ok', checkedAt: now, quarters: quarters.slice(0, 6) };
}
