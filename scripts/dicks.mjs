// Dick's Sporting Goods, once a day through Firecrawl. Writes .run/dicks.json, which save.mjs puts into the day file.
// A failure here never fails the daily run. --pages=FOLDER reads pages that were saved before, without any visit
// (the folder needs a pages.json with family, url, readAt and, for a page that failed, reason).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { RUN_DIR } from './lib/proof.mjs';
import { ROOT, readJson, readDay } from './lib/files.mjs';
import { CONFIG } from './lib/sizes.mjs';
import { easternDate } from './lib/dates.mjs';
import { scrapePage } from './lib/firecrawl.mjs';
import { pause } from './lib/visit.mjs';
import { readDicksPage, confirmShoe, countDicks } from './lib/dicks-page.mjs';

const config = readJson(path.join(ROOT, 'config/dicks.json'));

export async function readDicks({ pages = config.pages, limits = config, open, shoes = CONFIG.shoes, wait = pause, keep = () => {} }) {
  const out = { startedAt: null, readAt: null, pages: 0, credits: 0, refusals: 0, families: {}, shoes: {} };
  for (const s of shoes) out.shoes[s.code] = { code: s.code, confirmed: false };
  for (const p of pages) {
    const stop = out.refusals >= limits.mostRefusals ? "Dick's refused twice today, so we stopped asking."
      : out.pages >= limits.mostPages || out.credits + 1 > limits.mostCredits ? 'Today’s limit for this store was reached.' : null;
    if (stop) { out.families[p.family] = { status: 'not_read', url: p.url, reason: stop }; continue; }
    if (out.pages) await wait(2000);
    const res = await open(p);
    const readAt = res.readAt || new Date().toISOString();
    out.startedAt ||= readAt;
    out.readAt = readAt;
    out.pages++;
    out.credits += res.credits ?? 1;
    if (res.kind === 'refused') out.refusals++;
    if (res.html) keep(p, res.html);
    const page = res.kind === 'ok' ? readDicksPage(res.html) : { status: res.kind === 'refused' ? 'blocked' : 'error', reason: res.reason };
    if (page.status !== 'ok') { out.families[p.family] = { status: page.status, readAt, url: p.url, reason: page.reason }; continue; }
    out.families[p.family] = {
      status: 'ok', readAt, url: p.url, ...countDicks(page.colours), openColour: page.openColour, pictureCode: page.pictureCode,
      columns: ['colour', 'price', 'original', 'inStock', 'backOrder', 'storeOnly', 'notShown', 'styleNumber'],
      colours: page.colours.map((c) => [c.name, c.price, c.original, c.inStock, c.backOrder, c.storeOnly, c.notShown, c.styleNumbers.join(' ')]),
    };
    for (const s of shoes.filter((x) => x.family === p.family)) out.shoes[s.code] = { ...confirmShoe(page, s, config.neverByStyleNumber), readAt, url: p.url.split('?')[0] };
  }
  return out;
}

if (process.argv[1]?.endsWith('dicks.mjs')) {
  const folder = process.argv.find((a) => a.startsWith('--pages='))?.slice(8);
  const key = process.env.FIRECRAWL_API_KEY;
  const date = easternDate();
  if (!folder && readDay(date)?.dicks) console.log("Dick's was already read today. Once a day is the limit.");
  else if (!folder && !key) console.log("No Firecrawl key, so Dick's was not read.");
  else {
    const raw = path.join(RUN_DIR, 'dicks-raw');
    fs.mkdirSync(raw, { recursive: true });
    const saved = (p) => { const f = path.join(folder, `${p.family}.html.gz`); return fs.existsSync(f) ? { kind: 'ok', html: zlib.gunzipSync(fs.readFileSync(f)).toString(), readAt: p.readAt } : { kind: 'refused', readAt: p.readAt, reason: p.reason }; };
    const result = await readDicks({
      open: folder ? saved : (p) => scrapePage(p.url, { key }), wait: folder ? async () => {} : pause,
      ...(folder && { pages: readJson(path.join(folder, 'pages.json')), limits: { ...config, mostRefusals: 99 } }),
      keep: folder ? undefined : (p, html) => fs.writeFileSync(path.join(raw, `${p.family}.html.gz`), zlib.gzipSync(html)),
    });
    fs.writeFileSync(path.join(RUN_DIR, 'dicks.json'), `${JSON.stringify({ date: easternDate(new Date(result.startedAt || Date.now())), ...result })}\n`);
    for (const [f, x] of Object.entries(result.families)) console.log(`${f}: ${x.status} ${x.status === 'ok' ? `${x.onSale} of ${x.available} colours on sale, ${x.listed} listed` : x.reason}`);
    console.log(`Confirmed shoes: ${Object.values(result.shoes).filter((s) => s.confirmed).map((s) => s.code).join(', ') || 'none'}. ${result.pages} pages, ${result.credits} credits, ${result.refusals} refusals.`);
  }
}
