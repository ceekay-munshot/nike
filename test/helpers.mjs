import fs from 'node:fs';
import { CONFIG } from '../scripts/lib/sizes.mjs';
import { familiesAt } from '../scripts/lib/families-at.mjs';
import { buildAll } from '../scripts/lib/build.mjs';
export const fixture = (name) => { const t = fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'); return name.endsWith('.json') ? JSON.parse(t) : t; };
export const shoe = (code) => CONFIG.shoes.find((s) => s.code === code);
export const copy = (x) => structuredClone(x);
export const footLockerPage = (getDetails) => `<html><script>window.footlocker = {\n STATE_FROM_SERVER: ${JSON.stringify({ api: { productDetails: { getDetails } } })},\n other: {}}</script></html>`;
export const nikePage = (pageProps) => `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } })}</script></html>`;
export const build = (days, shoes = CONFIG.shoes) => buildAll({ days, shoes, familiesAt, now: '2026-01-01T00:00:00Z' });
/** Made-up readings, used only to test the rules. Never written to /public. */
export const reading = (code, store, status, date, { price = null, sizesIn = [], sizesOut = [], hour = 11 } = {}) => ({ code, store, status, readAt: `${date}T${hour}:17:00.000Z`, url: 'https://example.test', ...(status === 'in_stock' || status === 'sold_out' ? { price, discount: null, sizesIn, sizesOut } : { reason: 'test' }) });
export const run = (date, readings, more = {}) => ({ date, startedAt: `${date}T11:17:00.000Z`, finishedAt: `${date}T11:18:00.000Z`, mode: 'full', trigger: 'test', stores: [{ store: readings[0]?.store || 'nike', readings, families: [], rankings: null, ...more }] });
