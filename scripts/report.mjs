// Writes the short texts of the Report tab, after the data is saved. It visits no store.
// If anything goes wrong with the AI, the fixed sentences are used. This step can never cost us data: the data is on main already.
import fs from 'node:fs';
import path from 'node:path';
import { firstDay } from '../shared/measure.mjs';
import { bedrockConfigured, converse, usageLine } from './lib/bedrock.mjs';
import { easternDate } from './lib/dates.mjs';
import { fullReadingOf } from './lib/day-plan.mjs';
import { DATA, readDay, readJson, writeData } from './lib/files.mjs';
import { RUN_DIR } from './lib/proof.mjs';
import { writeReport } from './lib/report-writer.mjs';

const data = (name) => readJson(path.join(DATA, `${name}.json`));
const [products, latest, families, history, rankings, events, labels] = ['products', 'latest', 'families', 'history', 'rankings', 'events', 'labels'].map(data);
if (!products || !latest) { console.log('There is no data yet, so there is no report.'); process.exit(0); }
// The texts wait for the day's full reading, so a push early in the day cannot use up the two AI answers. Until then the page shows the fixed sentences.
if (!fullReadingOf(readDay(latest.date))) { console.log(`There is no full reading of ${latest.date} yet. The texts are written after it.`); process.exit(0); }

const folder = path.join(DATA, 'reports');
const have = (kind) => (fs.existsSync(folder) ? fs.readdirSync(folder) : []).map((f) => f.match(new RegExp(`^${kind}-(\\d+)\\.json$`))?.[1]).filter(Boolean).map(Number);

// If saving has to start again because someone else pushed first, the answer of this run is kept here and not asked for twice.
const memory = path.join(RUN_DIR, 'report-answers.json');
const remembered = readJson(memory, []);
const onAnswer = (a) => { remembered.push(a); fs.mkdirSync(RUN_DIR, { recursive: true }); fs.writeFileSync(memory, JSON.stringify(remembered)); };

const ask = !bedrockConfigured() ? null : async (question) => {
  const r = await converse({ ...question, retries: 2, timeoutMs: 90000, oneAnswer: true });
  for (const t of r.tried) console.log(`Not used: ${t.modelId} (${t.problem})`);
  console.log(`Model: ${r.modelId}. Tokens: ${usageLine(r.usage)}`);
  return r;
};

const { report, copies } = await writeReport({
  files: { products, families, history, rankings, events, labels, start: firstDay(products, latest), date: latest.date },
  previous: data('report'), have: { weeks: have('week'), months: have('month') }, ask, today: easternDate(), remembered: [...remembered], onAnswer, log: (t) => console.log(t),
});
for (const c of copies) { writeData(c.name, c.data); console.log(`Saved ${c.name}. It will not change again.`); }
writeData('report.json', report);
console.log(`Report of ${report.date} (day ${report.day}), written by ${report.by === 'ai' ? `AI (${report.model})` : 'fixed rules'}, calls today: ${report.calls.made}.`);
for (const p of report.points) console.log(`- ${p.text}`);
for (const [group, a] of Object.entries(report.answers)) console.log(`${group}: ${a.answer}. ${a.line}`);
