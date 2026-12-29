// Decides what a run has to do, from the real time and the saved data only.
// GitHub can start a timed run many hours late, so WHICH timer started it says nothing and is never used here.
import { STORES } from '../../config/stores.mjs';
import { FAMILIES } from '../../config/families.mjs';
import { easternDate } from './dates.mjs';
import { planDicks } from './dicks-plan.mjs';
import { familiesAt } from './families-at.mjs';
import { googleDue } from './google.mjs';
import { resultsDue } from './nike-results.mjs';
import { LABEL_STORES, labelRead } from './outside-build.mjs';
import { isGood, missesFacts } from './reading.mjs';
import { ALL_SHOES } from './sizes.mjs';

export const EARLIEST_HOUR = 10; // UTC
/**
 * Too early = the new US Eastern day has begun, but it is not 10:00 UTC yet.
 * After midnight UTC it is still the evening of the US day before: such a run is late, not early.
 */
export const tooEarly = (now) => now.getUTCHours() < EARLIEST_HOUR && easternDate(now) === now.toISOString().slice(0, 10);

/** The day's full reading: the last run that read everything, by a timer or the button. A push never counts, nor a run in which nothing worked. */
export const fullReadingOf = (day) => (day?.runs || []).filter((r) => r.mode === 'full' && r.trigger !== 'push' && r.good !== 0).at(-1) || null;

/** What one store still has to give today. all = read everything again. */
export const storeJob = (store, day, all = false) => ({
  shoes: ALL_SHOES.filter((s) => { const r = day?.readings?.[`${s.code}|${store}`]; return all || !isGood(r) || missesFacts(r, store); }),
  families: familiesAt(store).filter((f) => all || day?.families?.[`${f}|${store}`]?.status !== 'ok'),
  rankings: ['nike', 'footlocker'].includes(store) && (all || day?.rankings?.[store]?.status !== 'ok'),
});
export const labelsMissing = (day, store) => ALL_SHOES.filter((s) => !labelRead(day?.labels?.rows?.[`${s.code}|${store}`]));
export const offersMissing = (day) => STORES.filter((s) => day?.offers?.[s.id]?.status !== 'ok');

/**
 * Everything that is missing or failed today, in plain words. Empty = nothing to do.
 * The limits of a day are inside: Dick's pages, credits and tries, and the Google searches.
 */
export function missingToday({ days, date, now, results, dicks, google, has = {} }) {
  const day = days.find((d) => d.date === date);
  const list = [];
  for (const s of STORES) {
    const job = storeJob(s.id, day);
    if (job.shoes.length) list.push(`${s.name}: ${job.shoes.length} ${job.shoes.length === 1 ? 'shoe' : 'shoes'}`);
    if (job.families.length) list.push(`${s.name}: ${job.families.map((f) => FAMILIES.find((x) => x.id === f)?.name ?? f).join(', ')}`);
    if (job.rankings) list.push(`${s.name}: best-seller page`);
    if (LABEL_STORES.includes(s.id) && labelsMissing(day, s.id).length) list.push(`${s.name}: ${labelsMissing(day, s.id).length} shopper labels`);
  }
  if (offersMissing(day).length) list.push(`Offers: ${offersMissing(day).map((s) => s.name).join(', ')}`);
  if (has.firecrawl) {
    const plan = planDicks({ config: dicks, date, today: day?.dicks, before: days.filter((d) => d.date < date && d.dicks).at(-1)?.dicks });
    if (plan) list.push(`Dick's: ${plan.pages.map((p) => p.family || 'badge page').join(', ')}`);
  }
  if (resultsDue(results, now)) list.push("Nike's official results");
  if (has.serpapi && googleDue({ days, date, shoes: ALL_SHOES, config: google })) list.push('Google');
  return list;
}

/**
 * event    schedule, workflow_dispatch (the button) or push
 * button   full, failed or report: only for the button
 * report   the report.json that is there now: a timed run also writes the texts when that step failed after the full reading
 * Returns { mode: 'full' | 'failed' | 'report' | 'none', why, missing }
 */
export function planRun({ event, button = 'full', now, report, ...rest }) {
  if (event === 'workflow_dispatch' && button === 'full') return { mode: 'full', why: 'The button "full" always reads everything.', missing: [] };
  if (event === 'workflow_dispatch' && button === 'report') return { mode: 'report', why: 'The button "report" only writes the texts again.', missing: [] };
  if (event === 'schedule' && tooEarly(now)) return { mode: 'none', why: `It is before ${EARLIEST_HOUR}:00 UTC. A later start reads the stores.`, missing: [] };
  const date = easternDate(now);
  const full = fullReadingOf(rest.days.find((d) => d.date === date));
  if (event === 'schedule' && !full) return { mode: 'full', why: `There is no full reading of ${date} yet.`, missing: [] };
  const missing = missingToday({ ...rest, date, now });
  if (missing.length) return { mode: 'failed', why: `Missing or failed on ${date}: ${missing.join('; ')}.`, missing };
  if (event === 'schedule' && report?.date !== date) return { mode: 'report', why: `The texts of ${date} are not written yet.`, missing };
  return { mode: 'none', why: `Everything of ${date} is there already.`, missing };
}

/** Only for the log: "17 5 * * *" and the real time give { planned: '05:17', late: 332 } in minutes. */
export function lateness(cron, now) {
  const m = String(cron || '').match(/^(\d+) (\d+) \* \* \*$/);
  if (!m) return null;
  const at = Number(m[2]) * 60 + Number(m[1]);
  return { planned: `${m[2].padStart(2, '0')}:${m[1].padStart(2, '0')}`, late: (now.getUTCHours() * 60 + now.getUTCMinutes() - at + 1440) % 1440 };
}
