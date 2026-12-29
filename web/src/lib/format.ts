const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-12-29" -> "29 Dec". Dates in the data are already US Eastern. */
export const shortDate = (d: string) => { const [, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1]}`; };
export const longDate = (d: string) => `${shortDate(d)} ${d.slice(0, 4)}`;
const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const easternTime = (iso: string | null | undefined) => {
  if (!iso) return 'never';
  const p = Object.fromEntries(clock.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${String(p.dayPeriod).toLowerCase()}`;
};
const india = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true });
const indiaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
/** "4:12 PM India time". Late in the US day it is already the next day in India: then the Indian date is added. */
export const indiaTime = (iso: string, usDay: string) => { const at = new Date(iso), d = indiaDay.format(at); return `${india.format(at).replace(/\s/g, ' ')} India time${d === usDay ? '' : ` on ${shortDate(d)}`}`; };
const eastern = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
export const todayEastern = () => eastern.format(new Date());
export const money = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `$${Number.isInteger(n) ? n : n.toFixed(2)}`);
export const pct = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${Math.round(v * 100)}%`);
export const offText = (discount: number | null | undefined) => {
  if (discount === null || discount === undefined) return '';
  const p = Math.round(discount * 100);
  return p >= 1 ? `${p}% off` : p <= -1 ? 'Above our original price' : 'Full price';
};
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Lets a long colour name such as "Black/Black/University Red" go to the next line after a slash. */
export const soft = (s: string) => s.replace(/\//g, '/\u200b');
export { isWomens } from '@shared/measure.mjs';
