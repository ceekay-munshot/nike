// The words of the Report tab. It turns facts from measure.mjs into short pieces of text and fixed sentences.
// No calculation here, only rounding for the screen. The page and the daily job both use this file.
import { answerOf, dateOfDay, dayNumber, monthsTo, reportFacts, signsFor, FIRST_ARROW_DAY, WEEKLY_ARROW_DAY } from './measure.mjs';

const GROUP_NAMES = { Established: 'Nike classics', Newer: 'Nike newer', Rivals: 'Rivals' };
export const MONTH_GROUPS = ['Established', 'Newer'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayWords = (d) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const whole = (n) => Math.abs(Math.round(n));
/** 5.0 -> "5", 5.33 -> "5.3" */
export const oneDecimal = (n) => String(Math.round(n * 10) / 10);

const WHEN = { 'since we started': 'since we started', 'against the week before': 'against last week', 'last 7 days against the 7 days before': 'in 7 days', 'last 7 days against the first 7 days': 'since the first week' };
export const whenWords = (label) => WHEN[label] ?? null;
const moveWords = (c) => (!c ? null : c.direction === 'steady' ? 'was steady' : `${c.direction === 'up' ? 'rose' : 'fell'} by ${whole(c.points)} points`);
export const gapWords = (points, tone) => (tone === 'steady' ? 'about level with rivals' : `${whole(points)} points ${points < 0 ? 'better' : 'worse'} than rivals`);
const placeWords = (c) => (!c ? null : c.entered ? 'entered the first page' : c.left ? 'left the first page' : c.direction === 'steady' ? 'was steady' : `moved ${c.direction} by ${whole(c.places)} places`);
export const pageWords = (page) => (page.tone === null ? null : !page.up.length && !page.down.length ? 'no family moved' : `${page.up.length} moved up, ${page.down.length || 'none'} down`);

/** The four pieces a fact can put on the screen: name, value, move, when. null = this fact does not have it. */
export function factWords(fact, families) {
  const who = fact.group ? GROUP_NAMES[fact.group] : families.find((f) => f.id === fact.family)?.name ?? '';
  const when = fact.change ? whenWords(fact.change.label) : null;
  if (fact.kind === 'sale') return { name: who, value: `${Math.round(fact.value * 100)}% of colours on sale`, move: moveWords(fact.change), when };
  if (fact.kind === 'page') return { name: who, value: fact.value === null ? "not on Nike.com's best-seller page" : `place ${oneDecimal(fact.value)} on Nike.com's best-seller page`, move: placeWords(fact.change), when };
  if (fact.kind === 'rivals') return { name: `${who} on sale`, value: gapWords(fact.value, fact.tone), move: null, when: null };
  if (fact.kind === 'label') return { name: `${who} ${fact.colour}`.trim(), value: `${fact.value.toLocaleString('en-US')} bought in 7 days, Foot Locker's own label`, move: null, when: null };
  if (fact.kind === 'back') return { name: 'Nike sizes', value: `${fact.value || 'none'} came back in stock`, move: null, when: null };
  return { name: who, value: `${Math.round(fact.value * 100)}% of sizes in stock`, move: moveWords(fact.change), when };
}

/** The same four pieces for the three signs of one group. */
function signWords(signs) {
  const when = signs.label ? whenWords(signs.label) : null;
  return [
    { kind: 'sale', name: 'Share on sale', value: null, move: moveWords(signs.sale.change), when },
    { kind: 'rivals', name: 'Against rivals', value: signs.rivals.tone ? gapWords(signs.rivals.points, signs.rivals.tone) : null, move: null, when },
    { kind: 'page', name: 'Best-seller page', value: pageWords(signs.page), move: null, when },
  ];
}

/** A fixed sentence for one point. This is the safety net: it needs no AI. */
export function fixedPoint({ words: w, weekly }) {
  const now = weekly ? 'this week' : 'today';
  return w.move ? `${w.name}: ${w.value}. It ${w.move}${w.when && w.name.length + w.value.length < 40 ? ` ${w.when}` : ''}.` : `${w.name}: ${w.value} ${now}.`;
}
/** The fixed line under a month answer. */
export function fixedLine(signs, start, day) {
  if (day < FIRST_ARROW_DAY) return `First signs on ${dayWords(dateOfDay(start, FIRST_ARROW_DAY))}, first answer on ${dayWords(dateOfDay(start, WEEKLY_ARROW_DAY))}.`;
  const [sale, rivals] = signs;
  if (!sale.move) return 'Not enough good days to compare colours on sale.';
  return `${day < WEEKLY_ARROW_DAY ? 'So far: share' : 'Share'} on sale ${sale.move}${rivals.value ? `, ${rivals.value}` : ''}.`;
}

const POINTS = 4;
// Raise this by one when the wording rules for the AI change. The texts are then written again.
const TEXT_RULES = 3;
/** A short fingerprint of a text, the same in the browser and in the daily job. */
function fingerprint(text) { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); }

/**
 * Everything the written part needs for one day: facts in words, the signs, the answers and the fixed sentences.
 * `key` changes only when something that can be read on the screen changes, so no new AI call is made for the same facts.
 */
export function reportAt({ products, families, history, rankings, events, labels, start, date }) {
  const files = { products, families, history, rankings, events, labels, start, date };
  const { week, day, facts } = reportFacts(files);
  const said = facts.map((f) => ({ ...f, words: factWords(f, products.families) }));
  const month = monthsTo(start, date).at(-1);
  const groups = Object.fromEntries(MONTH_GROUPS.map((group, g) => {
    const signs = signsFor({ group, ...files });
    const words = signWords(signs).map((w, i) => ({ id: `${'cn'[g]}${i + 1}`, words: w }));
    return [group, { signs, answer: answerOf(signs, day), facts: words.filter((w) => w.words.move || w.words.value), line: fixedLine(words.map((w) => w.words), start, day) }];
  }));
  const linesFromAi = day >= FIRST_ARROW_DAY && MONTH_GROUPS.every((g) => groups[g].facts.length > 0);
  const key = fingerprint(JSON.stringify([TEXT_RULES, said.map((f) => [f.id, f.kind, f.words, f.tone, f.weekly]), MONTH_GROUPS.map((g) => [groups[g].answer, groups[g].facts, groups[g].line])]));
  return { day: dayNumber(start, date), date, week, month, facts: said, groups, linesFromAi, key, points: said.slice(0, POINTS).map((f) => ({ fact: f.id, text: fixedPoint(f) })) };
}
/** What the page shows beside a point: its icon and its colour come from the fact, never from the text. */
export const pointLook = (fact) => ({ kind: fact.kind, tone: fact.tone, direction: fact.change?.direction ?? null });
