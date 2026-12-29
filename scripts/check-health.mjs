// Runs last. Fails on purpose when a store gave under 80% of its readings, so GitHub sends an email.
// An extra source (labels, offers, official results, Google) only does that after 3 bad days in a row.
import path from 'node:path';
import { DATA, readJson } from './lib/files.mjs';
import { easternDate } from './lib/dates.mjs';
const health = readJson(path.join(DATA, 'health.json'));
let bad = 0;
if (health?.date !== easternDate()) { console.log(`::error::There is no data for today (${easternDate()}).`); bad++; }
for (const s of Object.values(health?.stores || {})) {
  console.log(`${s.ok ? 'OK  ' : 'BAD '} ${s.name}: ${s.received}/${s.expected} shoes, ${s.familiesReceived}/${s.familiesExpected} families. ${s.message}`);
  if (!s.ok) { console.log(`::error::${s.message}`); bad++; }
}
for (const s of Object.values(health?.outside || {})) {
  console.log(`${s.ok === null ? '-   ' : s.ok ? 'OK  ' : 'BAD '} ${s.name}: ${s.message}`);
  if (s.alarm) { console.log(`::error::${s.name}: ${s.badDays} bad days in a row. ${s.message}`); bad++; }
}
process.exit(bad ? 1 : 0);
