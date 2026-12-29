// The extra sources: shopper labels, today's offers, Nike's official results, and Google (only with a key).
// It runs after the shelf data is saved. A problem here never costs us the shelf data and never fails the day.
// Everything is read once a day; a later run of the same day only tries again what failed.
//   --only=labels,offers,results,google   only these parts
import fs from 'node:fs';
import path from 'node:path';
import { STORES } from '../config/stores.mjs';
import { ALL_SHOES } from './lib/sizes.mjs';
import { easternDate } from './lib/dates.mjs';
import { DATA, ROOT, readAllDays, readJson } from './lib/files.mjs';
import { RUN_DIR, saveProof } from './lib/proof.mjs';
import { Visitor } from './lib/visit.mjs';
import { visitLabels } from './lib/shopper-labels.mjs';
import { visitOffer } from './lib/offers-page.mjs';
import { RESULTS_SITE, visitResults } from './lib/nike-results.mjs';
import { visitGoogle } from './lib/google.mjs';
import { LABEL_STORES, TWICE, labelRead } from './lib/outside-build.mjs';
import { labelsMissing, offersMissing } from './lib/day-plan.mjs';

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const wanted = (part) => !only || only.includes(part);
const date = easternDate();
const days = readAllDays();
const today = days.find((d) => d.date === date) || {};
const out = { date, startedAt: new Date().toISOString() };
const save = () => { fs.mkdirSync(RUN_DIR, { recursive: true }); fs.writeFileSync(path.join(RUN_DIR, 'outside.json'), JSON.stringify(out)); };
/** One part failing never stops the others, and what is ready is on disk at once. */
const part = async (name, job) => {
  if (!wanted(name)) return;
  try { await job(); } catch (e) { console.log(`${name}: stopped - ${e.stack}`); }
  save();
};
save();

await Promise.all([
  part('labels', async () => {
    out.labels = { rows: {} };
    const everTwice = days.some((d) => d.labels?.again);
    await Promise.all(STORES.filter((s) => LABEL_STORES.includes(s.id)).map(async (store) => {
      const row = (s) => today.labels?.rows?.[`${s.code}|${store.id}`];
      const missing = labelsMissing(today, store.id);
      // A second try starts with a shoe that had a label today, to find a visit that is shown labels. Its first reading stays.
      const guide = missing.length ? ALL_SHOES.find((s) => row(s)?.status === 'ok') : null;
      const shoes = guide ? [guide, ...missing] : missing;
      if (!shoes.length) return;
      const again = !everTwice && store.id === 'footlocker' ? ALL_SHOES.filter((s) => TWICE.includes(s.code)) : [];
      const got = await visitLabels(store, new Visitor(store), shoes, { again });
      Object.assign(out.labels.rows, got.rows);
      if (again.length) out.labels.again = { ...out.labels.again, ...got.again };
      const n = (k) => Object.values(got.rows).filter((r) => r[k]).length;
      console.log(`${store.name} labels: ${shoes.length} pages, ${n('bought')} with "bought in 7 days", ${n('cart')} with "added to cart in 24 hours", ${Object.values(got.rows).filter((r) => !labelRead(r)).length} failed.`);
      saveProof('labels', store.id, got);
      save();
    }));
  }),
  part('offers', async () => {
    out.offers = {};
    await Promise.all(offersMissing(today).map(async (store) => {
      const o = await visitOffer(store, new Visitor(store));
      out.offers[store.id] = o;
      console.log(`${store.name} offer: ${o.status === 'ok' ? o.offers[0]?.words ?? 'no general offer' : o.reason}`);
    }));
  }),
  part('results', async () => {
    const got = await visitResults(new Visitor(RESULTS_SITE), readJson(path.join(DATA, 'nike-results.json')));
    if (!got) return console.log("Nike's official results: looked at within the last 7 days.");
    out.results = got;
    console.log(`Nike's official results: ${got.status === 'ok' ? `quarter ended ${got.quarters[0].end}, all of Nike ${got.quarters[0].rows[0].change}%` : got.reason}`);
  }),
  part('google', async () => {
    const products = readJson(path.join(DATA, 'products.json'), { shoes: [], extra: [] });
    const colours = Object.fromEntries([...products.shoes, ...(products.extra || [])].map((s) => [s.code, s.colour]));
    const got = await visitGoogle({ days, date, shoes: ALL_SHOES, colours, config: readJson(path.join(ROOT, 'config/google.json')), key: process.env.SERPAPI_KEY, log: (t) => console.log(t), progress: (g) => { out.google = g; save(); } });
    if (got) { const { answers, ...google } = got; out.google = google; if (answers) out.googleTrial = answers; }
    console.log(!got ? 'Google: nothing due today.' : got.connected ? `Google: ${got.searches} searches.` : 'Google: not connected (no key).');
  }),
]);
out.finishedAt = new Date().toISOString();
save();
process.exit(0);
