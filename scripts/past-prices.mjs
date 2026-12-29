// ONE-TIME job: looks for Internet Archive copies since September 2025. At most 60 slow requests.
// Keeps prices and best-seller positions only, never sizes. Everything is labelled "old saved copy".
import fs from 'node:fs';
import path from 'node:path';
import { Visitor } from './lib/visit.mjs';
import { easternDate } from './lib/dates.mjs';
import { RUN_DIR } from './lib/proof.mjs';
import { pickFamily } from './lib/family-list.mjs';
import { rankList } from './lib/rankings.mjs';
import { countFamily } from './lib/build.mjs';
import { readState, parseCategory } from './lib/footlocker-page.mjs';
import { readWall, parseWall } from './stores/nike.mjs';
import { FAMILIES } from '../config/families.mjs';

const MOST = 60;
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

async function main() {
  const visitor = new Visitor({ id: 'archive', name: 'Internet Archive', origin: 'https://web.archive.org' }, { delayMs: 3500 });
  const room = () => visitor.visits + 2 <= MOST && visitor.refusals < 3;
  const found = [];
  const problems = [];
  for (const p of PAGES) {
    if (!room()) break;
    const res = await visitor.get(`/cdx/search/cdx?url=${encodeURIComponent(p.url)}&from=20250901&output=json&fl=timestamp,original&filter=statuscode:200&collapse=timestamp:6&limit=30`);
    let rows = null;
    try { rows = res.kind === 'ok' ? (res.text.trim() ? JSON.parse(res.text).slice(1) : []) : null; } catch { /* counted as a problem below */ }
    console.log(`${p.store} ${p.page}: ${rows ? `${rows.length} monthly copies` : `no answer (${res.reason || 'unreadable list'})`}`);
    if (!rows) { problems.push(`${p.store} ${p.page}: ${res.reason || 'the list of copies could not be read'}`); continue; }
    found.push({ ...p, copies: rows.reverse() });
  }
  // Newest first, one page after the other, so every page gets its share of the 60 requests.
  const queue = [];
  for (let i = 0; found.some((p) => p.copies[i]); i++) for (const p of found) if (p.copies[i]) queue.push([p, p.copies[i]]);
  const copies = [];
  let unreadable = 0;
  for (const [p, [stamp, original]] of queue) {
    if (!room()) break;
    const res = await visitor.get(`/web/${stamp}id_/${original}`);
    const at = `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(8, 10)}:${stamp.slice(10, 12)}:${stamp.slice(12, 14)}Z`;
    const data = res.kind === 'ok' ? readCopy(p, res.text) : null;
    if (!data) { unreadable++; console.log(`  ${p.store} ${p.page} ${at.slice(0, 10)}: not usable (${res.reason || 'no product data in the copy'})`); continue; }
    copies.push({ label: 'old saved copy', store: p.store, page: p.page, date: easternDate(at), savedAt: at, link: `https://web.archive.org/web/${stamp}/${original}`, ...data });
    console.log(`  ${p.store} ${p.page} ${at.slice(0, 10)}: ok`);
  }
  copies.sort((a, b) => (a.savedAt < b.savedAt ? -1 : 1));
  const skipped = queue.length - copies.length - unreadable;
  const out = {
    label: 'old saved copy', status: copies.length ? 'done' : 'failed', triedAt: new Date().toISOString(), requests: visitor.visits,
    message: `${copies.length ? `Found ${copies.length} usable old copies` : 'No usable old copies'} with ${visitor.visits} requests. ${unreadable} copies could not be used${skipped ? ` and ${skipped} were not opened because ${visitor.refusals >= 3 ? 'the archive said "too many requests" three times, so we stopped' : `of the limit of ${MOST} requests`}` : ''}.${problems.length ? ` Problems: ${problems.join('; ')}.` : ''}`,
    note: 'Copies kept by the Internet Archive, not our own readings. First page of each list only. Prices and positions only: old copies say nothing reliable about sizes. Do not join them to our daily series.',
    copies,
  };
  fs.mkdirSync(RUN_DIR, { recursive: true });
  fs.writeFileSync(path.join(RUN_DIR, 'past-prices.json'), JSON.stringify(out));
  console.log(out.message);
}
if (process.argv[1]?.endsWith('past-prices.mjs')) await main();
