// Puts .run/results.json into /public/data and works out all dashboard files again.
// Safe to run twice, and safe to run again on top of newer data from GitHub.
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG } from './lib/sizes.mjs';
import { mergeRun } from './lib/merge.mjs';
import { buildAll } from './lib/build.mjs';
import { buildDicks } from './lib/dicks-build.mjs';
import { mergeDicks } from './lib/dicks-plan.mjs';
import { buildOutside, mergeOutside } from './lib/outside-build.mjs';
import { STORES } from '../config/stores.mjs';
import { ROOT, DATA, readAllDays, readJson, writeData } from './lib/files.mjs';
import { RUN_DIR } from './lib/proof.mjs';
import { familiesAt } from './lib/families-at.mjs';

// --past and --others put the result of a one-time job in place instead of a daily run.
const oneTime = { '--past': 'past-prices.json', '--others': 'difficult-stores.json' };
const job = Object.keys(oneTime).find((k) => process.argv.includes(k));
if (job) {
  fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'data', oneTime[job]), `${JSON.stringify(readJson(path.join(RUN_DIR, oneTime[job])), null, 1)}\n`);
}
// The dashboard only needs the outcome. The technical details stay in data/difficult-stores.json.
const shortNote = (t) => t && { ...t, stores: t.stores.map(({ seen, ...s }) => s) };
const run = job || process.argv.includes('--rebuild') ? null : readJson(path.join(RUN_DIR, 'results.json'));
const days = readAllDays();
if (run) {
  const known = new Set(days.filter((d) => d.date < run.date).flatMap((d) => Object.keys(d.titles || {})));
  const at = days.findIndex((d) => d.date === run.date);
  const day = mergeRun(at >= 0 ? days[at] : null, run, known);
  if (at >= 0) days[at] = day; else days.push(day);

  // Remember where Shoe Palace and DTLR keep each shoe.
  const file = path.join(ROOT, 'config/handles.json');
  const handles = readJson(file, {});
  for (const s of run.stores) if (s.handles && Object.keys(s.handles).length) handles[s.store] = { ...handles[s.store], ...s.handles };
  fs.writeFileSync(file, `${JSON.stringify(handles, null, 2)}\n`);
}
// Dick's and the extra sources are kept apart from the five stores. What was read well stays, a later run only fills gaps.
const apart = (name) => (job || process.argv.includes('--rebuild') ? null : readJson(path.join(RUN_DIR, name)));
const dicks = apart('dicks.json');
if (dicks) {
  const { date, ...result } = dicks;
  const day = days.find((d) => d.date === date);
  if (day) day.dicks = mergeDicks(day.dicks, result);
}
const outside = apart('outside.json');
if (outside) {
  const day = days.find((d) => d.date === outside.date);
  if (day) mergeOutside(day, outside);
  // what Google answered in the trial, kept once and apart from the website; a trial that broke off half way is filled up
  if (outside.googleTrial) {
    const file = path.join(ROOT, 'data/google-trial.json'), old = readJson(file), more = outside.googleTrial;
    fs.writeFileSync(file, `${JSON.stringify({ ...more, shoes: { ...(old?.version === more.version && old.shoes), ...more.shoes } }, null, 1)}\n`);
  }
}
const now = run?.finishedAt || days.at(-1)?.runs.at(-1)?.finishedAt || new Date().toISOString();
const { today, ...files } = buildAll({
  days, now, shoes: CONFIG.shoes, extra: CONFIG.extra, familiesAt,
  past: readJson(path.join(ROOT, 'data/past-prices.json')), otherStores: shortNote(readJson(path.join(ROOT, 'data/difficult-stores.json'))) || { status: 'not_tested', message: "Dick's, JD Sports, Finish Line and Hibbett refused simple visits. The one-time Firecrawl test has not run yet." },
});
const sixth = buildDicks({ days, shoes: CONFIG.shoes, now });
files['dicks.json'] = sixth.file;
files['health.json'].dicks = sixth.health; // kept apart from the five stores: it never makes the daily run fail
const google = readJson(path.join(ROOT, 'config/google.json'));
const more = buildOutside({ days, stores: STORES, now, googleStores: google.stores, plan: google.plans[google.plan] });
Object.assign(files, more.files);
files['health.json'].outside = more.health; // an alarm only after 3 bad days in a row
for (const [name, data] of Object.entries(files)) writeData(name, data);
if (today) writeData(`days/${today.date}.json`, today);
console.log(`Saved ${Object.keys(files).length} files and ${days.length} day(s) to ${path.relative(ROOT, DATA) || DATA}.`);
