import { parseRobots, isAllowed } from './robots.mjs';

// An honest, plain visitor name. No disguises.
export const USER_AGENT = 'shelf-price-reader/1.0';
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const REFUSED = new Set([401, 403, 406, 429]);
const looksLikeRefusal = (text) => text.length < 60000 && /captcha|access denied|are you (a )?(human|robot)|pardon our interruption|request blocked/i.test(text);

/** Turns a web answer into: ok, not_found, blocked or error. */
export function judge(status, text = '') {
  if (REFUSED.has(status) || (status === 503 && looksLikeRefusal(text))) return { kind: 'blocked', reason: `The store refused the visit (code ${status}).` };
  if (status === 404 || status === 410) return { kind: 'not_found', reason: 'The store says this page does not exist.' };
  if (status < 200 || status >= 300) return { kind: 'error', reason: `The store answered with code ${status}.` };
  if (looksLikeRefusal(text)) return { kind: 'blocked', reason: 'The store showed a "prove you are human" page.' };
  return { kind: 'ok' };
}

/** One polite visitor per store: one page at a time, a pause between pages, robots.txt obeyed. */
export class Visitor {
  constructor(store, { delayMs = 1000, fetchImpl = fetch } = {}) {
    Object.assign(this, { store, delayMs, fetchImpl, rules: null, last: 0, refusals: 0, visits: 0 });
  }

  async waitTurn() {
    const wait = this.last + this.delayMs + Math.random() * 400 - Date.now();
    if (wait > 0) await pause(wait);
    this.last = Date.now();
  }

  async raw(url) {
    await this.waitTurn();
    this.visits++;
    try {
      const res = await this.fetchImpl(url, { headers: { 'user-agent': USER_AGENT, accept: '*/*' }, signal: AbortSignal.timeout(45000) });
      const text = await res.text();
      return { status: res.status, text, url: res.url || url };
    } catch (e) {
      return { status: 0, text: '', url, failure: e.name === 'TimeoutError' ? 'The store took too long to answer.' : `Could not reach the store (${e.cause?.code || e.message}).` };
    } finally {
      this.last = Date.now();
    }
  }

  async mayVisit(url) {
    if (!this.rules) {
      let res = await this.raw(`${this.store.origin}/robots.txt`);
      if (res.status !== 200 && res.status !== 404) {
        await pause(3000);
        res = await this.raw(`${this.store.origin}/robots.txt`);
      }
      if (res.status !== 200 && res.status !== 404) return { kind: REFUSED.has(res.status) ? 'blocked' : 'error', reason: "Could not read the store's visitor rules (robots.txt), so we did not visit." };
      this.rules = res.status === 200 ? parseRobots(res.text) : [];
    }
    return isAllowed(this.rules, url) ? null : { kind: 'error', reason: "The store's visitor rules (robots.txt) do not allow this page." };
  }

  async get(path) {
    const url = path.startsWith('http') ? path : this.store.origin + path;
    if (this.refusals >= 3) return { kind: 'blocked', reason: 'The store refused three visits in a row, so we stopped asking today.', url };
    const no = await this.mayVisit(url);
    if (no) return { ...no, url };
    let res = await this.raw(url);
    if (res.failure || res.status >= 500 || res.status === 429) {
      await pause(res.status === 429 ? 15000 : 4000);
      res = await this.raw(url);
    }
    const verdict = res.failure ? { kind: 'error', reason: res.failure } : judge(res.status, res.text);
    this.refusals = verdict.kind === 'blocked' ? this.refusals + 1 : 0;
    return { ...verdict, text: res.text, status: res.status, url: res.url };
  }
}
