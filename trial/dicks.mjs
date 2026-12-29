// One-time test of the addresses the owner named. Basic service, one page each, stop after 2 refusals.
import fs from 'node:fs'; import zlib from 'node:zlib';
import { scrapePage } from '../scripts/lib/firecrawl.mjs';
import { pause } from '../scripts/lib/visit.mjs';
import { readDicksPage } from '../scripts/lib/dicks-page.mjs';
const D = 'https://www.dickssportinggoods.com';
const af1 = JSON.parse(fs.readFileSync('config/dicks.json')).pages.find((p) => p.family === 'af1').url;
const pages = [
  ['list-lifestyle', `${D}/f/mens-nike-lifestyle-sneakers-x-brand-202112`], ['list-casual', `${D}/f/mens-casual-athletic-sneakers-4285-202104`],
  ['dunk-other', `${D}/p/nike-mens-dunk-low-retro-shoes-26nikmcasuwx5pruvz6rs/26nikmcasuwx5pruvz6rs`], ['af1-again', af1], ['af1-other', `${D}/p/nike-mens-air-force-1-07-shoes-26nikmcasurfrc107lwfc/26nikmcasurfrc107lwfc`],
];
fs.mkdirSync('.run/trial', { recursive: true });
const log = []; let refusals = 0;
for (const [name, url] of pages) {
  if (refusals >= 2) { log.push({ name, url, kind: 'not_tried', reason: 'Two refusals, so we stopped.' }); continue; }
  if (name === 'af1-other' && log.at(-1)?.kind === 'ok') { log.push({ name, url, kind: 'not_needed' }); continue; }
  if (log.length) await pause(2000);
  const r = await scrapePage(url, { key: process.env.FIRECRAWL_API_KEY });
  if (r.kind === 'refused') refusals++;
  if (r.html) fs.writeFileSync(`.run/trial/${name}.html.gz`, zlib.gzipSync(r.html));
  const p = r.html && !name.startsWith('list') ? readDicksPage(r.html) : null;
  log.push({ name, url, readAt: new Date().toISOString(), kind: r.kind, credits: r.credits, reason: r.reason, size: r.html?.length, colours: p?.colours?.length, pictureCode: p?.pictureCode });
  console.log(JSON.stringify(log.at(-1)));
}
fs.writeFileSync('.run/trial/log.json', JSON.stringify(log, null, 1));
