// Puts one run's results into the file of that day. Doing it twice changes nothing.
import { FACT_FIELDS, isGood, isShelf, sameFacts } from './reading.mjs';

const later = (a, b) => (a.readAt >= b.readAt ? a : b);

function addReading(day, incoming, mode) {
  const key = `${incoming.code}|${incoming.store}`;
  const now = day.readings[key];
  if (!now) { day.readings[key] = incoming; return; }
  if (now.readAt === incoming.readAt) return;
  // A failed try never replaces a good reading of the same day.
  if (isGood(now) !== isGood(incoming)) { day.readings[key] = isGood(now) ? now : incoming; return; }
  // A reading made under older rules is replaced, not kept as "what we saw earlier today".
  const age = (incoming.rules || 1) - (now.rules || 1);
  if (age < 0) return;
  if (age > 0) { day.readings[key] = incoming; delete day.earlierToday[key]; return; }
  // A catch-up run only fills gaps. A good reading keeps its price, sizes and time; only new facts are added to it.
  if (mode === 'failed') {
    if (isShelf(now) && isShelf(incoming) && (incoming.facts || 1) > (now.facts || 1)) {
      for (const k of FACT_FIELDS) if (now[k] === undefined && incoming[k] !== undefined) now[k] = incoming[k];
      now.facts = incoming.facts;
      now.factsReadAt = incoming.readAt;
    }
    return;
  }
  const last = later(now, incoming);
  const first = last === now ? incoming : now;
  day.readings[key] = last;
  if (isGood(last) && !sameFacts(first, last)) {
    const list = (day.earlierToday[key] ||= []);
    if (!list.some((r) => r.readAt === first.readAt)) list.push(first);
    list.sort((a, b) => (a.readAt < b.readAt ? -1 : 1));
  }
}

const better = (now, incoming) => {
  if (!now) return incoming;
  if ((now.status === 'ok') !== (incoming.status === 'ok')) return now.status === 'ok' ? now : incoming;
  return later(now, incoming);
};

const packColour = (c) => [c.code, c.price, c.original, c.inStock, c.justIn];

/** knownCodes: style codes first seen on earlier days. Titles are only stored on the day a code first appears. */
export function mergeRun(day, run, knownCodes = new Set()) {
  day ||= { date: run.date, runs: [], readings: {}, earlierToday: {}, families: {}, rankings: {}, titles: {} };
  if (!day.runs.some((r) => r.startedAt === run.startedAt)) {
    day.runs.push({ startedAt: run.startedAt, finishedAt: run.finishedAt, mode: run.mode, trigger: run.trigger, good: run.stores.reduce((n, s) => n + s.readings.filter(isGood).length, 0) });
    day.runs.sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1));
  }
  for (const s of run.stores) {
    for (const r of s.readings) addReading(day, r, run.mode);
    for (const f of s.families) {
      const { colours, ...rest } = f;
      const key = `${f.family}|${f.store}`;
      day.families[key] = better(day.families[key], colours ? { ...rest, colours: colours.map(packColour) } : rest);
      for (const c of colours || []) if (!knownCodes.has(c.code) && !day.titles[c.code]) day.titles[c.code] = c.title;
    }
    if (s.rankings) day.rankings[s.store] = better(day.rankings[s.store], s.rankings);
  }
  return day;
}
