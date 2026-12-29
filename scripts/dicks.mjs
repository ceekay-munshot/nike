// Dick's Sporting Goods, once a day through Firecrawl. A failure here never fails the daily run.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { RUN_DIR } from './lib/proof.mjs';
import { ROOT, readJson } from './lib/files.mjs';
import { scrapePage } from './lib/firecrawl.mjs';
import { pause } from './lib/visit.mjs';

const config = readJson(path.join(ROOT, 'config/dicks.json'));
const key = process.env.FIRECRAWL_API_KEY;
const raw = path.join(RUN_DIR, 'dicks-raw');
fs.mkdirSync(raw, { recursive: true });
let credits = 0;
let refusals = 0;
for (const p of config.pages.slice(0, config.mostPages)) {
  if (!key || refusals >= config.mostRefusals || credits >= config.mostCredits - 5) break;
  const res = await scrapePage(p.url, { key });
  credits += res.credits;
  if (res.kind === 'refused') refusals++;
  if (res.html) fs.writeFileSync(path.join(raw, `${p.family}.html.gz`), zlib.gzipSync(res.html));
  console.log(`${p.family}: ${res.kind} ${res.reason || `${res.html.length} characters`} (${res.credits} credits)`);
  await pause(2000);
}
console.log(key ? `${credits} credits used.` : 'No Firecrawl key.');
