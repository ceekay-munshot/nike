// Dick's own file for the dashboard. Never mixed with the five main stores, never in an average or a trend.
const NAME = "Dick's Sporting Goods";

export function buildDicks({ days, shoes, now }) {
  const withDicks = [...days].filter((d) => d.dicks).sort((a, b) => (a.date < b.date ? -1 : 1));
  const today = [...days].sort((a, b) => (a.date < b.date ? -1 : 1)).at(-1);
  const last = withDicks.at(-1);
  const isToday = !!last && last.date === today?.date;
  const rows = withDicks.flatMap((d) => Object.entries(d.dicks.families).map(([family, f]) => [d.date, family, f.status, f.listed ?? null, f.available ?? null, f.onSale ?? null, f.saleUnknown ?? null, f.backOrderOnly ?? null, f.storeOnly ?? null, f.stockNotShown ?? null]));
  const readings = {};
  for (const s of shoes) {
    const mine = withDicks.map((d) => ({ date: d.date, ...d.dicks.shoes[s.code] }));
    const now_ = isToday ? mine.at(-1) : null;
    const good = mine.filter((r) => r.confirmed).at(-1);
    if (now_?.confirmed) { const { code, confirmed, styleNumberColour, ...r } = now_; readings[s.code] = { ...r, confirmed: true, stale: false }; }
    else readings[s.code] = { confirmed: false, status: now_?.readAt ? 'not_confirmed' : 'not_read', stale: true, ...(now_?.readAt && { readAt: now_.readAt, url: now_.url }), ...(good && { lastGood: { date: good.date, status: good.status, price: good.price, sizes: good.sizes } }) };
  }
  // The Top Seller badge belongs to a whole shoe page with all its colours. Ours = a badge on one of our family pages.
  const pageOf = (url) => String(url || '').split('?')[0].split('/').at(-1);
  const badgeDays = withDicks.filter((d) => d.dicks.topSellers).map((d) => ({ date: d.date, status: d.dicks.topSellers.status, families: [...new Set((d.dicks.topSellers.badges || []).map((b) => b.family).filter(Boolean))] }));
  const badge = withDicks.filter((d) => d.dicks.topSellers).at(-1);
  const top = badge?.dicks.topSellers;
  const ours = (top?.badges || []).filter((b) => b.family);
  const topSellers = top ? {
    date: badge.date, status: top.status, url: top.url, readAt: top.readAt, reason: top.reason, sortedBy: top.sortedBy, shown: top.shown, total: top.total, families: badgeDays.at(-1).families,
    shoes: shoes.filter((s) => { const r = badge.dicks.shoes[s.code]; return r?.confirmed && ours.some((b) => b.page === pageOf(r.url)); }).map((s) => s.code),
    positions: Object.fromEntries(ours.filter((b) => b.position).map((b) => [b.family, b.position])), days: badgeDays,
  } : null;
  const f = Object.values(last?.dicks.families || {});
  const ok = f.filter((x) => x.status === 'ok');
  const confirmed = Object.values(readings).filter((r) => r.confirmed).length;
  const by = (how) => Object.values(readings).filter((r) => r.confirmed && (r.matchedBy || 'photo name') === how).length;
  const lastGoodAt = withDicks.flatMap((d) => Object.values(d.dicks.families).filter((x) => x.status === 'ok').map((x) => x.readAt)).sort().at(-1) || null;
  const message = !last ? `${NAME} has not been read yet.`
    : !isToday ? `${NAME} was not read today. The last reading is from ${last.date}.`
      : `${NAME} answered for ${ok.length} of ${f.length} family pages, and ${confirmed} of our ${shoes.length} shoes could be confirmed${confirmed ? ` (${by('photo name')} by photo name, ${by('style number')} by style number)` : ''}.`;
  return {
    file: {
      updatedAt: now, name: NAME, startedOn: withDicks[0]?.date || null, date: last?.date || null,
      note: 'Shown separately. Never part of an average or a trend. available = at least one size can be bought online now. Back-order and in-store-only are counted apart. A shoe is filled in only when a photo name on the page carries its exact style code, or when the store\'s own style number is ours on exactly one colour of the page (matchedBy).',
      columns: ['date', 'family', 'status', 'listed', 'available', 'onSale', 'saleUnknown', 'backOrderOnly', 'storeOnly', 'stockNotShown'],
      rows,
      urls: Object.fromEntries(Object.entries(last?.dicks.families || {}).map(([k, x]) => [k, x.url.split('?')[0]])),
      reasons: Object.fromEntries(Object.entries(last?.dicks.families || {}).filter(([, x]) => x.reason).map(([k, x]) => [k, x.reason])),
      readings,
      ...(topSellers && { topSellers }),
    },
    health: { name: NAME, separate: true, ok: isToday && ok.length > 0, readToday: isToday, lastGoodAt, familiesExpected: f.length, familiesReceived: ok.length, shoesConfirmed: confirmed, pages: last?.dicks.pages ?? 0, credits: last?.dicks.credits ?? 0, refusals: last?.dicks.refusals ?? 0, message },
  };
}
