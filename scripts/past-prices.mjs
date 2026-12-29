// ONE-TIME job: looks for Internet Archive copies since September 2025. First try: 16 requests, refused.
// Second and last try, approved by the owner: at most 44 requests, a full minute apart, stop at the first refusal.
// Keeps prices and best-seller positions only, never sizes. Everything is labelled "old saved copy".
import fs from 'node:fs';
import path from 'node:path';
import { USER_AGENT } from './lib/visit.mjs';
import { parseRobots, isAllowed } from './lib/robots.mjs';
import { easternDate } from './lib/dates.mjs';
import { RUN_DIR } from './lib/proof.mjs';
import { pickFamily } from './lib/family-list.mjs';
import { rankList } from './lib/rankings.mjs';
import { countFamily } from './lib/build.mjs';
import { readState, parseCategory } from './lib/footlocker-page.mjs';
import { readWall, parseWall } from './stores/nike.mjs';
import { FAMILIES } from '../config/families.mjs';

const MOST = 44;
const GAP_MS = 61000;
const MINUTES = 65; // the job itself is stopped at 75
const N = 'www.nike.com/w/';
const F = 'www.footlocker.com/category/';
const PAGES = [
  { store: 'nike', page: 'best sellers', url: `${N}mens-best-shoes-76m50znik1zy7ok`, best: true },
  { store: 'footlocker', page: 'best sellers', url: `${F}mens/shoes/best.html`, best: true },
  { store: 'nike', page: 'Air Force 1', url: `${N}mens-air-force-1-shoes-5sj3yznik1zy7ok`, families: ['af1'] },
  { store: 'nike', page: 'Dunk', url: `${N}mens-dunk-shoes-90aohznik1zy7ok`, families: ['dunk'] },
  { store: 'nike', page: 'Air Jordan 1', url: `${N}mens-jordan-1-shoes-4fokyznik1zy7ok`, families: ['aj1low', 'aj1mid', 'aj1high'] },
  { store: 'footlocker', page: 'Air Force 1', url: `${F}mens/shoes/nike/air-force-1.html`, families: ['af1'] },
  { store: 'footlocker', page: 'Dunk', url: `${F}mens/shoes/nike/dunk.html`, families: ['dunk'] },
  { store: 'footlocker', page: 'Air Jordan 1', url: `${F}mens/shoes/jordan/aj-1.html`, families: ['aj1low', 'aj1mid', 'aj1high'] },
  { store: 'footlocker', page: 'Samba', url: `${F}shoes/adidas/samba.html`, families: ['samba'] },
];

export function readCopy(p, html) {
  const nikeRows = p.store === 'nike' ? parseWall(readWall(html)?.productGroupings) : null;
  const list = p.store === 'footlocker' ? parseCategory(readState(html)) : null;
  const rows = nikeRows?.length ? nikeRows : list ? list.items.map((i) => [i]) : null;
  if (!rows) return null;
  if (p.best) return { outOf: rows.length, positions: rankList(rows, p.store === 'nike' ? FAMILIES.filter((f) => f.brand === 'Nike') : FAMILIES) };
  const items = rows.flat();
  return { firstPageOnly: true, families: Object.fromEntries(p.families.map((f) => {
    const colours = pickFamily(f, items).map((c) => [c.code, c.price, c.original, c.inStock, null]);
    return [f, { ...countFamily({ status: 'ok', colours }, new Map()), prices: colours.map((c) => c.slice(0, 3)) }];
  })) };
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const REFUSALS = new Set([401, 403, 429]);

/** "Retry-After" can be a number of seconds or a date. Returns milliseconds, or 0. */
export function retryAfterMs(value, now = Date.now()) {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, at - now) : 0;
}

/** One visitor that never hurries: a full minute after each answer, no second try, and it leaves at the first refusal. */
export class SlowVisitor {
  constructor({ most = MOST, gapMs = GAP_MS, minutes = MINUTES, fetchImpl = fetch, wait = pause, clock = Date.now } = {}) {
    Object.assign(this, { most, gapMs, fetchImpl, wait, clock, used: 0, nextAt: 0, endAt: clock() + minutes * 60000, stopped: null });
  }

  async get(url) {
    if (!this.stopped && this.used >= this.most) this.stopped = `the limit of ${this.most} requests was reached`;
    if (!this.stopped && Math.max(this.nextAt, this.clock()) > this.endAt) this.stopped = 'the time for this job was used up';
    if (this.stopped) return { kind: 'stopped', reason: this.stopped };
    if (this.nextAt > this.clock()) await this.wait(this.nextAt - this.clock());
    this.used++;
    let res; let text = '';
    try {
      res = await this.fetchImpl(url, { redirect: 'manual', headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(50000) });
      text = await res.text();
    } catch (e) {
      this.nextAt = this.clock() + this.gapMs;
      const code = e.cause?.code || e.name;
      // The archive closes the door on visitors it finds too busy. That is a refusal too.
      if (/ECONNREFUSED|ECONNRESET/.test(code)) { this.stopped = `the archive refused the connection (${code})`; return { kind: 'refused', reason: this.stopped }; }
      return { kind: 'error', reason: `no answer (${code})` };
    }
    this.nextAt = this.clock() + Math.max(this.gapMs, retryAfterMs(res.headers?.get?.('retry-after'), this.clock()));
    if (REFUSALS.has(res.status)) { this.stopped = `the archive refused (code ${res.status})`; return { kind: 'refused', reason: this.stopped }; }
    return res.status === 200 ? { kind: 'ok', text } : { kind: 'error', status: res.status, reason: `code ${res.status}` };
  }
}

async function main() {
  const visitor = new SlowVisitor();
  const site = 'https://web.archive.org';
  const found = [];
  const problems = [];
  const robots = await visitor.get(`${site}/robots.txt`);
  const rules = robots.kind === 'ok' ? parseRobots(robots.text) : robots.status === 404 ? [] : null;
  for (const p of rules ? PAGES : []) {
    const url = `${site}/cdx/search/cdx?url=${encodeURIComponent(p.url)}&from=20250901&output=json&fl=timestamp,original&filter=statuscode:200&collapse=timestamp:6&limit=30`;
    if (!isAllowed(rules, url)) { problems.push(`${p.store} ${p.page}: not allowed by robots.txt`); continue; }
    const res = await visitor.get(url);
    if (res.kind === 'stopped' || res.kind === 'refused') break;
    let rows = null;
    try { rows = res.kind === 'ok' ? (res.text.trim() ? JSON.parse(res.text).slice(1) : []) : null; } catch { /* counted as a problem below */ }
    console.log(`${p.store} ${p.page}: ${rows ? `${rows.length} monthly copies ${rows.map((r) => r[0]).join(' ')}` : `no list (${res.reason || 'unreadable'})`}`);
    if (!rows) { problems.push(`${p.store} ${p.page}: ${res.reason || 'the list of copies could not be read'}`); continue; }
    found.push({ ...p, copies: rows.reverse() });
  }
  // Newest first, one page after the other, so every page gets its share of the requests.
  const queue = [];
  for (let i = 0; found.some((p) => p.copies[i]); i++) for (const p of found) if (p.copies[i]) queue.push([p, p.copies[i]]);
  const raw = path.join(RUN_DIR, 'past-raw');
  fs.mkdirSync(raw, { recursive: true });
  const copies = [];
  let unusable = 0;
  for (const [p, [stamp, original]] of queue) {
    const url = `${site}/web/${stamp}id_/${original}`;
    if (!isAllowed(rules, url)) { unusable++; continue; }
    const res = await visitor.get(url);
    if (res.kind === 'stopped') break;
    const at = `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(8, 10)}:${stamp.slice(10, 12)}:${stamp.slice(12, 14)}Z`;
    // The page itself is kept as an artifact, so a reading problem can be solved without asking the archive again.
    if (res.kind === 'ok') fs.writeFileSync(path.join(raw, `${p.store}-${p.page.replace(/\W+/g, '-')}-${stamp}.html`), res.text);
    const data = res.kind === 'ok' ? readCopy(p, res.text) : null;
    if (!data) unusable++;
    else copies.push({ label: 'old saved copy', store: p.store, page: p.page, date: easternDate(at), savedAt: at, link: `${site}/web/${stamp}/${original}`, ...data });
    console.log(`  ${p.store} ${p.page} ${at.slice(0, 10)}: ${data ? 'ok' : `not usable (${res.reason || 'no product data in the copy'})`}`);
    if (res.kind === 'refused') break;
  }
  copies.sort((a, b) => (a.savedAt < b.savedAt ? -1 : 1));
  const unopened = queue.length - copies.length - unusable;
  const out = {
    label: 'old saved copy', status: copies.length ? 'done' : 'failed', triedAt: new Date().toISOString(), requests: 16 + visitor.used,
    message: `Second and last try: ${copies.length || 'no'} usable old copies with ${visitor.used} requests.${unusable ? ` ${unusable} could not be used.` : ''}${unopened > 0 ? ` ${unopened} were not opened.` : ''}${visitor.stopped ? ` We stopped because ${visitor.stopped}.` : ''}${problems.length ? ` Problems: ${problems.join('; ')}.` : ''} This topic is closed.`,
    note: 'Copies kept by the Internet Archive, not our own readings. First page of each list only. Prices and positions only: old copies say nothing reliable about sizes. Do not join them to our daily series.',
    copies,
  };
  fs.writeFileSync(path.join(RUN_DIR, 'past-prices.json'), JSON.stringify(out));
  console.log(out.message);
}
if (process.argv[1]?.endsWith('past-prices.mjs')) await main();
