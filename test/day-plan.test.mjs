// When does a run read everything, only the gaps, or nothing? Pretend days, no store and no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { STORES } from '../config/stores.mjs';
import { easternDate } from '../scripts/lib/dates.mjs';
import { fullReadingOf, lateness, missingToday, planRun, tooEarly } from '../scripts/lib/day-plan.mjs';
import { familiesAt } from '../scripts/lib/families-at.mjs';
import { FACTS } from '../scripts/lib/reading.mjs';
import { ALL_SHOES } from '../scripts/lib/sizes.mjs';

const json = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const dicks = json('config/dicks.json'), google = json('config/google.json');
const TIMERS = ['05:17', '08:17', '11:17', '14:17', '17:17'];
const at = (date, time, lateHours = 0) => new Date(Date.parse(`${date}T${time}:00Z`) + lateHours * 3600000);

/** A small world: every run decides, and a run that reads puts the day in the saved data. works = stores that answer. */
function world({ works = () => true, has = {} } = {}) {
  const days = [], log = [];
  const results = { status: 'ok', checkedAt: '2027-01-04T12:00:00Z' }; let report = null;
  const start = (event, now, button) => {
    const date = easternDate(now), plan = planRun({ event, button, now, days, results, report, dicks, google, has });
    log.push(plan.mode);
    if (!['full', 'failed'].includes(plan.mode)) { if (plan.mode === 'report') report = { date }; return plan; }
    let day = days.find((d) => d.date === date);
    if (!day) days.push(day = { date, runs: [], readings: {}, families: {}, rankings: {}, labels: { rows: {} }, offers: {} });
    const ok = (store) => works(store, log.length);
    for (const { id } of STORES) if (ok(id)) {
      for (const s of ALL_SHOES) day.readings[`${s.code}|${id}`] = { status: 'in_stock', facts: FACTS, readAt: now.toISOString() };
      for (const f of familiesAt(id)) day.families[`${f}|${id}`] = { status: 'ok' };
      if (['nike', 'footlocker'].includes(id)) day.rankings[id] = { status: 'ok' };
      if (['footlocker', 'champs'].includes(id)) for (const s of ALL_SHOES) day.labels.rows[`${s.code}|${id}`] = { status: 'not_shown' };
      day.offers[id] = { status: 'ok' };
    }
    day.runs.push({ startedAt: now.toISOString(), finishedAt: now.toISOString(), mode: plan.mode, trigger: event, good: Object.values(day.readings).length });
    if (fullReadingOf(day)) report = { date };
    return plan;
  };
  return { days, log, start };
}
const wholeDay = (date, late, w = world()) => { for (const t of TIMERS) w.start('schedule', at(date, t, late)); return w; };

test('Timers on time: two do nothing, the third reads everything, the rest find nothing to do', () => {
  assert.deepEqual(wholeDay('2027-01-05', 0).log, ['none', 'none', 'full', 'none', 'none']);
});
test('Timers 5 hours late: the first one (10:17) already reads everything', () => {
  assert.deepEqual(wholeDay('2027-01-05', 5).log, ['full', 'none', 'none', 'none', 'none']);
});
test('Timers 10 hours late: read once at 15:17. The last one (03:17 UTC) is still the same US day and finds nothing to do', () => {
  const w = wholeDay('2027-01-05', 10);
  assert.deepEqual(w.log, ['full', 'none', 'none', 'none', 'none']);
  assert.deepEqual(w.days.map((d) => d.date), ['2027-01-05']);
});
test('The first run fails completely: the next one reads everything again. One store fails: only that store is read again', () => {
  const nothing = wholeDay('2027-01-05', 0, world({ works: (s, run) => run > 3 }));
  assert.deepEqual(nothing.log, ['none', 'none', 'full', 'full', 'none']);
  const w = world({ works: (s, run) => run > 3 || s !== 'champs' });
  for (const t of TIMERS.slice(0, 4)) w.start('schedule', at('2027-01-05', t));
  assert.deepEqual(w.log, ['none', 'none', 'full', 'failed']);
  assert.equal(w.start('schedule', at('2027-01-05', '17:17')).mode, 'none');
  const again = planRun({ event: 'schedule', now: at('2027-01-05', '14:17'), days: [{ ...w.days[0], readings: { ...w.days[0].readings, 'CW2288-111|champs': { status: 'blocked' } } }], results: { status: 'ok', checkedAt: '2027-01-04T12:00:00Z' }, report: { date: '2027-01-05' }, dicks, google });
  assert.deepEqual([again.mode, again.missing], ['failed', ['Champs Sports: 1 shoe']]);
});
test('After midnight UTC it can still be the same US day: such a late run saves that day', () => {
  const w = world(), now = new Date('2027-01-06T03:40:00Z'); // 22:40 on 5 January in New York
  assert.equal(tooEarly(now), false);
  assert.equal(w.start('schedule', now).mode, 'full');
  assert.equal(w.days[0].date, '2027-01-05');
  assert.equal(w.start('schedule', new Date('2027-01-06T04:30:00Z')).mode, 'none', 'and once it is there, nothing');
  assert.equal(w.start('schedule', new Date('2027-01-06T05:30:00Z')).mode, 'none', 'the new US day has begun, but it is before 10:00 UTC');
  assert.equal(w.start('schedule', new Date('2027-01-06T10:00:00Z')).mode, 'full');
  assert.deepEqual([tooEarly(new Date('2027-07-06T03:59:00Z')), tooEarly(new Date('2027-07-06T04:01:00Z'))], [false, true], 'also in summer time');
});
test('A push is never the full reading of the day. The button "full" always reads everything', () => {
  const w = world(), noon = at('2027-01-05', '11:00');
  w.start('push', noon);
  assert.equal(w.days[0].runs[0].mode, 'failed');
  assert.equal(fullReadingOf(w.days[0]), null);
  assert.equal(fullReadingOf({ runs: [{ mode: 'full', trigger: 'push' }] }), null, 'an old full run by a push does not count either');
  assert.equal(w.start('push', noon).mode, 'none');
  assert.equal(w.start('schedule', at('2027-01-05', '11:17')).mode, 'full');
  assert.equal(w.start('workflow_dispatch', at('2027-01-05', '03:00'), 'full').mode, 'full', 'at any time');
  assert.equal(w.start('workflow_dispatch', at('2027-01-05', '18:00'), 'full').mode, 'full', 'also when everything is there');
  assert.equal(w.start('workflow_dispatch', at('2027-01-05', '18:30'), 'failed').mode, 'none');
  assert.equal(w.start('workflow_dispatch', at('2027-01-05', '18:30'), 'report').mode, 'report');
});
test('The texts are written by a later timer when that step failed after the full reading', () => {
  const w = wholeDay('2027-01-05', 0);
  assert.equal(planRun({ event: 'schedule', now: at('2027-01-05', '17:17'), days: w.days, results: { status: 'ok', checkedAt: '2027-01-04T12:00:00Z' }, report: { date: '2027-01-04' }, dicks, google }).mode, 'report');
});
test("The limits are per day: a used up day at Dick's or Google is not a gap that starts runs again and again", () => {
  const w = wholeDay('2027-01-05', 0), date = '2027-01-05', now = at(date, '14:17'), results = { status: 'ok', checkedAt: '2027-01-04T12:00:00Z' };
  const missing = (more, has = { firecrawl: true, serpapi: true }) => missingToday({ days: [{ ...w.days[0], ...more }], date, now, results, dicks, google, has });
  assert.deepEqual(missing({}, {}), [], 'without the keys nothing is asked');
  assert.equal(missing({}).length, 2);
  const full = { pages: 14, credits: 14, families: {} };
  assert.deepEqual(missing({ dicks: full, google: { connected: true, tries: 2, searches: 8 } }), []);
  assert.deepEqual(missing({ dicks: full, google: { connected: false } }), ['Google'], 'a key that was added during the day is used the same day');
  assert.deepEqual(missingToday({ days: w.days, date, now, results: { status: 'error', checkedAt: '2027-01-05T11:00:00Z' }, dicks, google }), ["Nike's official results"]);
});
test('The log says how late GitHub was, and the timer changes nothing', () => {
  assert.deepEqual(lateness('17 5 * * *', new Date('2027-01-05T10:49:00Z')), { planned: '05:17', late: 332 });
  assert.deepEqual(lateness('17 17 * * *', new Date('2027-01-06T03:17:00Z')), { planned: '17:17', late: 600 });
  const code = fs.readFileSync(new URL('../scripts/lib/day-plan.mjs', import.meta.url), 'utf8').split('export function planRun')[1].split('/** Only for the log')[0];
  assert.ok(!/TIMER|cron|lateness/.test(code));
  const yml = fs.readFileSync(new URL('../.github/workflows/daily.yml', import.meta.url), 'utf8');
  assert.deepEqual([...yml.matchAll(/- cron: '(\d+) (\d+) /g)].map((m) => `${m[2].padStart(2, '0')}:${m[1]}`), TIMERS);
  assert.equal(yml.split('github.event.schedule').length - 1, 2, 'only in the name of the run and in the log line');
});
test('The first step works before any package is installed and visits nothing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-')), out = path.join(dir, 'out');
  fs.writeFileSync(out, '');
  const run = (now, event, more) => { fs.writeFileSync(out, ''); const said = execFileSync('node', ['scripts/plan.mjs', `--now=${now}`], { cwd: new URL('..', import.meta.url), env: { PATH: process.env.PATH, DATA_DIR: path.join(dir, 'data'), GITHUB_EVENT_NAME: event, GITHUB_OUTPUT: out, ...more } }).toString(); return [fs.readFileSync(out, 'utf8'), said]; };
  assert.deepEqual(run('2027-01-05T09:58:00Z', 'schedule', { TIMER: '17 5 * * *' })[0], 'mode=none\nvisit=false\n');
  const [mode, said] = run('2027-01-05T10:49:00Z', 'schedule', { TIMER: '17 5 * * *' });
  assert.equal(mode, 'mode=full\nvisit=true\n');
  assert.match(said, /planned for 05:17 UTC. It really started at 10:49 UTC, 5 h 32 min late/);
  fs.rmSync(dir, { recursive: true });
});
