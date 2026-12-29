// Which Dick's pages to open in this run, and how a second run of the day is added to the first one.
const add = (list, k) => list.reduce((a, r) => a + (r[k] || 0), 0);
/** The runs of a day. Days saved before 30 Dec 2026 had one run and no list. */
export const runsOf = (dicks) => dicks.runs || [{ startedAt: dicks.startedAt, pages: dicks.pages, credits: dicks.credits, refusals: dicks.refusals }];

/**
 * First run of a day: every family and the badge page. One family that failed yesterday comes first (in turn, when there are more),
 * the other failed ones come last, so that two refusals in a row can never cost us the pages that do work.
 * Second run of a day: one more try for what failed. Returns null when there is nothing to do.
 */
export function planDicks({ config, today, before, date }) {
  const badge = { ...config.badges, badges: true };
  if (!today) {
    const failed = config.pages.filter((p) => before && before.families[p.family] && before.families[p.family].status !== 'ok');
    const first = failed.length ? failed[Math.floor(Date.parse(date) / 86400000) % failed.length] : null;
    return { pages: [...(first ? [first] : []), ...config.pages.filter((p) => !failed.includes(p)), badge, ...failed.filter((p) => p !== first)], limits: config };
  }
  const again = (x) => !x || (x.status !== 'ok' && (x.tries ?? 1) < 2);
  const pages = [...config.pages.filter((p) => again(today.families[p.family])), ...(again(today.topSellers) ? [badge] : [])];
  const used = runsOf(today);
  const limits = { ...config, mostPages: config.mostPages - add(used, 'pages'), mostCredits: config.mostCredits - add(used, 'credits') };
  return pages.length && limits.mostPages > 0 && limits.mostCredits > 0 ? { pages, limits } : null;
}

const triesOf = (now, next) => (now ? now.tries ?? (now.status === 'not_read' ? 0 : 1) : 0) + (next.status === 'not_read' ? 0 : 1);
/** Adds a run to the day. A good page is never replaced. Doing it twice changes nothing. */
export function mergeDicks(day, run) {
  if (!day) { const { pages, credits, refusals, ...rest } = run; return { ...rest, pages, credits, refusals, runs: [{ startedAt: run.startedAt, pages, credits, refusals }] }; }
  const runs = runsOf(day);
  if (runs.some((r) => r.startedAt === run.startedAt)) return day;
  const out = { ...day, families: { ...day.families }, shoes: { ...day.shoes }, runs: [...runs, { startedAt: run.startedAt, pages: run.pages, credits: run.credits, refusals: run.refusals }] };
  const put = (now, next) => (now?.status === 'ok' ? now : next.status === 'not_read' && now ? now : { ...next, tries: triesOf(now, next) });
  for (const [f, x] of Object.entries(run.families)) out.families[f] = put(out.families[f], x);
  for (const [code, s] of Object.entries(run.shoes)) if (s.readAt && !out.shoes[code]?.confirmed) out.shoes[code] = s;
  if (run.topSellers) out.topSellers = put(out.topSellers, run.topSellers);
  for (const k of ['pages', 'credits', 'refusals']) out[k] = add(out.runs, k);
  if (run.readAt > out.readAt) out.readAt = run.readAt;
  return out;
}
