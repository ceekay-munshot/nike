// Visits the five stores side by side and writes what it saw to .run/results.json.
// It never touches /public/data: scripts/save.mjs does that.
//   --mode=full     read everything
//   --mode=failed   read only what is missing or failed today (and new facts for good readings, see FACTS in lib/reading.mjs)
//   --stores=a,b    only these stores
import fs from 'node:fs';
import { ALL_SHOES, CONFIG } from './lib/sizes.mjs';
import { STORES } from '../config/stores.mjs';
import { FAMILIES } from '../config/families.mjs';
import { familiesAt } from './lib/families-at.mjs';
import { easternDate } from './lib/dates.mjs';
import { Visitor } from './lib/visit.mjs';
import { isGood, missesFacts, plainReading } from './lib/reading.mjs';
import { RUN_DIR } from './lib/proof.mjs';
import { readDay } from './lib/files.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const mode = args.mode === 'failed' ? 'failed' : 'full';
const startedAt = new Date().toISOString();
const date = easternDate(startedAt);
const today = readDay(date);
const handles = JSON.parse(fs.readFileSync(new URL('../config/handles.json', import.meta.url), 'utf8'));

const jobFor = (store) => {
  const all = mode === 'full';
  return {
    allShoes: CONFIG.shoes, familyList: FAMILIES, handles: handles[store] || {},
    shoes: ALL_SHOES.filter((s) => { const r = today?.readings?.[`${s.code}|${store}`]; return all || !isGood(r) || missesFacts(r, store); }),
    families: familiesAt(store).filter((f) => all || today?.families?.[`${f}|${store}`]?.status !== 'ok'),
    rankings: ['nike', 'footlocker'].includes(store) && (all || today?.rankings?.[store]?.status !== 'ok'),
  };
};

const chosen = STORES.filter((s) => !args.stores || args.stores.split(',').includes(s.id));
const results = await Promise.all(chosen.map(async (store) => {
  const job = jobFor(store.id);
  if (!job.shoes.length && !job.families.length && !job.rankings) { console.log(`${store.name}: nothing to retry.`); return null; }
  const began = Date.now();
  const visitor = new Visitor(store);
  try {
    // One store failing must never stop the others.
    const { read } = await import(`./stores/${store.id}.mjs`);
    const out = await read(store, visitor, job);
    const good = out.readings.filter(isGood).length;
    console.log(`${store.name}: ${good} of ${job.shoes.length} shoe readings, ${out.families.filter((f) => f.status === 'ok').length} of ${job.families.length} family counts, ${Math.round((Date.now() - began) / 1000)} seconds.`);
    for (const r of [...out.readings, ...out.families].filter((x) => ['blocked', 'error'].includes(x.status))) console.log(`  ${store.name} ${r.code || r.family}: ${r.status} - ${r.reason}`);
    return { store: store.id, ...out };
  } catch (e) {
    console.log(`${store.name}: the reader stopped - ${e.stack}`);
    const reason = `The reader stopped unexpectedly (${e.message.split('\n')[0]}).`;
    return { store: store.id, readings: job.shoes.map((s) => plainReading(s, store.id, 'error', { url: store.origin, reason })), families: job.families.map((family) => ({ family, store: store.id, status: 'error', readAt: new Date().toISOString(), url: store.origin, reason })), rankings: job.rankings ? { status: 'error', readAt: new Date().toISOString(), url: store.origin, reason } : null };
  }
}));

fs.mkdirSync(RUN_DIR, { recursive: true });
fs.writeFileSync(`${RUN_DIR}/results.json`, JSON.stringify({ date, startedAt, finishedAt: new Date().toISOString(), mode, trigger: process.env.GITHUB_EVENT_NAME || 'local', stores: results.filter(Boolean) }));
console.log(`Finished. Results for ${date} are ready to save.`);
process.exit(0);
