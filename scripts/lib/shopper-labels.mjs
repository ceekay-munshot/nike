// The shopper label on a Foot Locker or Champs shoe page, such as "IN DEMAND 1,987 purchased in the last 7 days".
// It is the store's own label. It is not a count of sales, and "no label" is not zero.
// The page asks for it itself: the answer has /partners/mt/ in its address and carries a number and a line of text.
import { createRequire } from 'node:module';
import { judge, USER_AGENT } from './visit.mjs';

export const TYPES = { purchase: 'bought', cart: 'cart' }; // what we save it as
const PERIODS = { bought: 10080, cart: 1380 }; // minutes the store uses: 7 days, and "24 hours"
export const WAIT = 6000;

const flat = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
export const numberIn = (words) => { const m = String(words).match(/\d[\d,]*/); return m ? Number(m[0].replace(/,/g, '')) : null; };

/** The page asks its label helper two or three times. Only after the second full answer do we know that there is no label. */
export const isFullAnswer = (text) => text.includes('"op":"sst"');
const ENOUGH = 2;

/** The labels inside one answer: [{ type, count, minutes, sku, words }]. A "Best Seller" badge has another shape and is left out. */
export function labelsInAnswer(text) {
  let list;
  try { list = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1)); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list.filter((o) => o?.op === 'socialProofPDP' && o.args?.[0] && !Array.isArray(o.args[0]) && TYPES[o.args[0].proof_type]).map((o) => {
    const { proof_type, count, lookback, product_id } = o.args[0];
    return { type: TYPES[proof_type], count: Number(count), minutes: Number(lookback), sku: String(product_id || ''), words: flat(String(o.args[1]?.content || '').replace(/\{\{\s*count\s*\}\}/g, Number(count).toLocaleString('en-US'))) };
  }).filter((l) => Number.isFinite(l.count) && l.count > 0);
}

/** Which kind of label a visible line is. Anything we do not know is left out. */
export const typeOfWords = (words) => (/(purchased|bought).*7 days/i.test(words) ? 'bought' : /added to (cart|bag).*24 hours/i.test(words) ? 'cart' : null);

/**
 * Puts the answer and the visible words side by side. Both must say the same number, else the label is marked doubtful.
 * answers: labels from the page's own answers. visible: the lines a shopper can read.
 */
export function readLabels({ answers, visible, sku }) {
  const out = {};
  for (const type of Object.values(TYPES)) {
    const said = answers.filter((a) => a.type === type && (!a.sku || a.sku.toUpperCase() === sku.toUpperCase())).at(-1) || null;
    const words = visible.map(flat).filter((v) => typeOfWords(v) === type);
    const seen = words.at(-1) ?? null;
    if (!said && !seen) continue;
    const label = { count: said?.count ?? numberIn(seen), minutes: said?.minutes ?? PERIODS[type], words: seen ?? said.words };
    const why = !said ? 'We saw the words, but not the number behind them.'
      : !seen ? 'The number arrived, but the words were not on the page.'
        : numberIn(seen) !== said.count ? `The words say ${numberIn(seen)}, the answer says ${said.count}.`
          : said.minutes !== PERIODS[type] ? `The store used another period (${said.minutes} minutes).` : null;
    if (why) Object.assign(label, { doubtful: true, why });
    out[type] = label;
  }
  return out;
}

// The page needs its own addresses, its waiting-room helper and the tag helper that asks for the label. All else stays closed:
// no pictures, no videos, no advertising trackers.
const NEEDED = /(^|\.)(footlocker|champssports|queue-it)\.(com|net)$|^assets\.adobedtm\.com$/;

const LOOKS = 5; // how many visits the first shoe may take to find one that is shown labels

/**
 * Reads every shoe in one visit. TRAP: the store shows its labels to about 6 of 10 visits and keeps that choice for the whole
 * visit (seen on 29 Dec 2026). So "no label" means something only in a visit that is shown labels on other shoes.
 * open(shoe, fresh) reads one page, in a new visit when fresh is true.
 */
export async function readAll(shoes, open) {
  const got = new Map(), unsure = [];
  let sees = false, visits = 0;
  for (const [i, shoe] of shoes.entries()) {
    for (let k = 0; k < (i === 0 ? LOOKS : 1); k++) {
      const fresh = !sees; // until a label shows up, every page is a new visit
      if (fresh) visits++;
      let row = await open(shoe, fresh);
      if (row.status === 'error') row = await open(shoe, false);
      got.set(shoe.code, row);
      if (row.status === 'ok') sees = true;
      if (row.status !== 'not_shown' || sees) break;
    }
    if (!sees && got.get(shoe.code).status === 'not_shown') unsure.push(shoe);
  }
  for (const shoe of unsure) got.set(shoe.code, sees ? await open(shoe, false) : { ...got.get(shoe.code), status: 'error', reason: 'None of our visits was shown any label today, so we cannot tell.' });
  return { rows: got, visits, sees };
}

/** Opens the shoe pages of one store, one by one, and waits up to 6 seconds for the label. */
export async function visitLabels(store, visitor, shoes, { again = [], browser } = {}) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const own = browser || await chromium.launch();
  const out = { rows: {}, again: {} };
  let context = null;
  const one = async (shoe, fresh) => {
    const url = `${store.origin}/product/~/${shoe.footLockerSku}.html`;
    if (visitor.refusals >= 3) return { status: 'blocked', url, reason: 'The store refused three visits in a row, so we stopped asking today.' };
    const no = await visitor.mayVisit(url);
    if (no) return { status: no.kind, url, reason: no.reason };
    await visitor.waitTurn();
    if (fresh || !context) { await context?.close().catch(() => {}); context = await own.newContext({ userAgent: USER_AGENT, viewport: { width: 1280, height: 900 }, locale: 'en-US' }); }
    const page = await context.newPage();
    const answers = [];
    let full = 0;
    try {
      await page.route('**/*', (r) => { const q = r.request(); return !NEEDED.test(new URL(q.url()).hostname) || ['image', 'media', 'font'].includes(q.resourceType()) ? r.abort() : r.continue(); });
      page.on('response', async (r) => { if (!r.url().includes('/partners/mt/')) return; const text = await r.text().catch(() => ''); if (isFullAnswer(text)) full++; answers.push(...labelsInAnswer(text)); });
      const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      const status = res?.status() ?? 0;
      const verdict = judge(status, status === 200 ? '' : await res.text().catch(() => ''));
      visitor.refusals = verdict.kind === 'blocked' ? visitor.refusals + 1 : 0;
      const readAt = new Date().toISOString();
      if (verdict.kind === 'not_found') return { status: 'not_listed', url, readAt };
      if (verdict.kind !== 'ok') return { status: verdict.kind, url, readAt, reason: verdict.reason };
      const look = () => page.$$eval('[class*="socialproof" i]', (els) => els.map((e) => e.textContent)).catch(() => []);
      const visible = new Set();
      const until = Date.now() + WAIT;
      let calm = 0;
      while (Date.now() < until) {
        for (const v of await look()) visible.add(flat(v));
        // number and words are both there, or the helper gave its last answer without a label: a few more looks, then go on
        if ((answers.length && visible.size) || full > ENOUGH) { if (++calm > 3) break; }
        await page.waitForTimeout(250);
      }
      const labels = readLabels({ answers, visible: [...visible], sku: shoe.footLockerSku });
      // A slow page is not a page without a label.
      if (!Object.keys(labels).length && full < ENOUGH) return { status: 'error', url, readAt: new Date().toISOString(), reason: "The page opened, but the store's label helper did not answer in time." };
      return { status: Object.keys(labels).length ? 'ok' : 'not_shown', url, readAt: new Date().toISOString(), ...labels };
    } catch (e) {
      return { status: 'error', url, readAt: new Date().toISOString(), reason: `The page did not open properly (${e.message.split('\n')[0].slice(0, 120)}).` };
    } finally {
      visitor.last = Date.now();
      await page.close().catch(() => {});
    }
  };
  try {
    const { rows, visits } = await readAll(shoes, one);
    for (const [code, row] of rows) out.rows[`${code}|${store.id}`] = row;
    out.visits = visits;
    // The second look is a new visit on purpose: it shows whether another visitor sees the same.
    for (const shoe of again) out.again[`${shoe.code}|${store.id}`] = await one(shoe, true);
  } finally {
    await context?.close().catch(() => {});
    if (!browser) await own.close();
  }
  return out;
}
