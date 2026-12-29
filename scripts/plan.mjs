// First step of every run: what is there to do? It visits no store and needs no installed packages, so a run with nothing to do ends in seconds.
// The rules are in lib/day-plan.mjs. The answer goes to the next steps as "mode" (full, failed, report, none) and "visit" (true, false).
//   --now=2026-12-30T10:49:00Z   try it with another time
import fs from 'node:fs';
import path from 'node:path';
import { lateness, planRun } from './lib/day-plan.mjs';
import { easternDate } from './lib/dates.mjs';
import { DATA, ROOT, readAllDays, readJson } from './lib/files.mjs';

const now = new Date(process.argv.find((a) => a.startsWith('--now='))?.slice(6) || Date.now());
const event = process.env.GITHUB_EVENT_NAME || 'workflow_dispatch';
const plan = planRun({
  event, now, button: process.env.BUTTON || 'full', days: readAllDays(), results: readJson(path.join(DATA, 'nike-results.json')), report: readJson(path.join(DATA, 'report.json')),
  dicks: readJson(path.join(ROOT, 'config/dicks.json')), google: readJson(path.join(ROOT, 'config/google.json')),
  has: { firecrawl: process.env.HAS_FIRECRAWL === 'true', serpapi: process.env.HAS_SERPAPI === 'true' },
});
const timer = event === 'schedule' ? lateness(process.env.TIMER, now) : null;
const lines = [
  timer ? `Timer planned for ${timer.planned} UTC. It really started at ${now.toISOString().slice(11, 16)} UTC, ${Math.floor(timer.late / 60)} h ${timer.late % 60} min late.` : `Started by ${{ push: 'a push', workflow_dispatch: 'the button', schedule: 'a timer' }[event] || event} at ${now.toISOString().slice(11, 16)} UTC.`,
  `US Eastern day: ${easternDate(now)}.`,
  `Decision: ${{ full: 'read everything', failed: 'read only what is missing or failed', report: 'only write the texts', none: 'nothing to do, so no store visit and nothing is saved' }[plan.mode]}. ${plan.why}`,
];
console.log(lines.join('\n'));
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `mode=${plan.mode}\nvisit=${['full', 'failed'].includes(plan.mode)}\n`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n\n')}\n`);
