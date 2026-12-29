import test from 'node:test';
import assert from 'node:assert/strict';
import { dateOfDay } from '../shared/measure.mjs';
import { reportAt } from '../shared/report.mjs';
import { checkAnswer, checkText, questionFor } from '../scripts/lib/report-check.mjs';
import { writeReport } from '../scripts/lib/report-writer.mjs';

// Small made-up numbers, only to test the rules. They never leave this folder.
const START = '2026-12-29';
const columns = ['date', 'family', 'store', 'status', 'listed', 'available', 'onDiscount', 'averageDiscount', 'averageDiscountAllColours', 'partial'];
const products = {
  groups: ['Established', 'Newer', 'Rivals'],
  families: [['af1', 'Air Force 1', 'Established', 'Nike'], ['p6000', 'P-6000', 'Newer', 'Nike'], ['samba', 'adidas Samba', 'Rivals', 'adidas']].map(([id, name, group, brand]) => ({ id, name, group, brand })),
  shoes: [],
};
/** Classics fall from 50 to 40 on sale after a few days, rivals stay at 30, newer rise. */
function world(days, late = 4) {
  const all = Array.from({ length: days }, (_, i) => i + 1);
  const on = { af1: [50, 40], p6000: [30, 36], samba: [30, 30] };
  return {
    products, history: { series: {} }, events: { events: [] }, start: START, date: dateOfDay(START, days),
    families: { columns, rows: all.flatMap((d) => Object.keys(on).map((f) => [dateOfDay(START, d), f, 'nike', 'ok', 100, 100, on[f][d < late ? 0 : 1], 0.3, 0.1, 0])) },
    rankings: { stores: { nike: { days: all.map((d) => ({ date: dateOfDay(START, d), status: 'ok', positions: { af1: { position: d < late ? 9 : 5, who: "Men's Shoes" }, p6000: { position: 12, who: 'Shoes' } } })) } } },
  };
}
const report = reportAt(world(10));
const GOOD = JSON.stringify({ points: ['{f1.name}: {f1}, and it {f1.move}.', '{f2.name}: {f2}, and it {f2.move}.', '{f3.name}: {f3}, and it {f3.move}.'], classics: '{c1.name}: it {c1.move}.', newer: '{n1.name}: it {n1.move}.' });
const answer = (point) => JSON.stringify({ ...JSON.parse(GOOD), points: [point, ...JSON.parse(GOOD).points.slice(1)] });

test('facts in words, and fixed sentences without any AI', () => {
  assert.equal(report.points[0].text, 'Nike classics: 40% of colours on sale. It fell by 10 points since we started.');
  assert.equal(report.points[1].text, 'Nike newer: 36% of colours on sale. It rose by 6 points since we started.');
  assert.equal(report.points[2].text, 'Rivals: 30% of colours on sale. It was steady since we started.');
  assert.deepEqual(report.facts.slice(0, 3).map((f) => f.tone), ['good', 'bad', 'none']);
  assert.equal(report.groups.Established.answer, 'early');
  assert.equal(report.groups.Established.line, 'So far: share on sale fell by 10 points, 10 points better than rivals.');
  const one = reportAt(world(1));
  assert.equal(one.points[0].text, 'Nike classics: 50% of colours on sale today.');
  assert.equal(one.groups.Newer.line, 'First signs on 3 Jan, first answer on 11 Jan.');
});
test('a good answer is filled in by our code', () => {
  const r = checkAnswer(GOOD, report);
  assert.equal(r.problem, undefined);
  assert.equal(r.points[0].text, 'Nike classics: 40% of colours on sale, and it fell by 10 points.');
  assert.equal(r.lines.Newer, 'Share on sale: it rose by 6 points.');
});
test('bad answers are refused, each for its own reason', () => {
  const bad = {
    'an invented number': ['{f1.name}: {f1}, and it {f1.move}, 7 of them.', /digit/],
    'a number in words': ['{f1.name}: {f1}, and it {f1.move}, half of it.', /number in words/],
    'a wrong direction': ['{f1.name}: {f1}, and it rose.', /movement word/],
    'a turned direction': ['{f1.name}: {f1}, and it never {f1.move}.', /"no"/],
    'a movement word on no list': ['{f1.name}: {f1}, and it {f1.move} and plunged.', /word that is not allowed \("plunged"\)/],
    'a store text': ['{f1.name}: {f1}, and it {f1.move}, members save here.', /word that is not allowed/],
    'the wrong time word': ['{f1.name}: {f1} this week, and it {f1.move}.', /wrong time word/],
    'another start': ['Now {f1.name}: {f1}, and it {f1.move}.', /another start/],
    'a movement left out': ['{f1.name}: {f1} now.', /leaves out the movement/],
    'a cause': ['{f1.name}: {f1}, and it {f1.move} because of it.', /reason/],
    'another cause': ['{f1.name}: {f1}, and it {f1.move} due to it.', /reason/],
    'a sales claim': ['{f1.name}: {f1}, and it {f1.move}, with pairs sold.', /claim about sales/],
    'a demand claim': ['{f1.name}: {f1}, and it {f1.move}, with demand.', /claim about sales/],
    'an unknown placeholder': ['{f1.name}: {f99}.', /unknown placeholder/],
    'an unknown part': ['{f1.name}: {f1.reason}.', /unknown placeholder/],
    'the number of another fact': ['{f1.name}: {f2}, and it {f2.move}.', /does not follow its own name/],
    'a name written by the AI': ['Dunk: {f1}, and it {f1.move}.', /name outside/],
    'too many words': ['{f1.name}: here this week it has {f1}, and with this it {f1.move} {f1.when} in the week.', /more than 16 words/],
    'a judgement': ['{f1.name}: {f1}, and it {f1.move}, a strong week.', /judgement/],
    'a link': ['{f1.name}: {f1}, and it {f1.move} (http://x/y).', /not allowed/],
  };
  for (const [what, [point, why]] of Object.entries(bad)) assert.match(checkAnswer(answer(point), report).problem ?? 'accepted', why, what);
  assert.match(checkAnswer(GOOD.slice(0, 90), report).problem, /not complete/);
  assert.match(checkAnswer('{"points":[]}', report).problem, /3 or 4 points/);
  assert.match(checkAnswer(answer(JSON.parse(GOOD).points[1]), report).problem, /same fact twice/);
  assert.match(checkAnswer(GOOD.replace('{c1.name}: it {c1.move}.', '{n1.name}: it {n1.move}.'), report).problem, /line "classics" has an unknown placeholder/);
  assert.match(checkText('', new Map()).problem, /empty/);
});
test("a store's label is always called Foot Locker's own label, and never sales", () => {
  const w = world(1);
  w.products = { ...products, shoes: [{ code: 'A', family: 'af1', colour: 'White/White' }] };
  w.labels = { columns: ['date', 'code', 'store', 'status', 'bought', 'cart', 'doubtful'], rows: [[START, 'A', 'footlocker', 'ok', 1987, 98, 0], [START, 'A', 'champs', 'ok', 5000, null, 0]] };
  const r = reportAt(w), f = r.facts.at(-1);
  assert.deepEqual([f.kind, f.words.name, f.words.value], ['label', 'Air Force 1 White/White', "1,987 bought in 7 days, Foot Locker's own label"]);
  const known = new Map([[f.id, { ...f.words, weekly: f.weekly }]]);
  assert.equal(checkText(`{${f.id}.name}: {${f.id}} today.`, known).text, "Air Force 1 White/White: 1,987 bought in 7 days, Foot Locker's own label today.");
  for (const claim of ['pairs sold', 'sales', 'shoppers buy it', 'bought', 'in demand', 'popular', 'the label']) assert.ok(checkText(`{${f.id}.name}: {${f.id}} today, ${claim}.`, known).problem, claim);
  w.labels.rows[0][6] = 1;
  assert.ok(!reportAt(w).facts.some((x) => x.kind === 'label'), 'a doubtful label is never a fact');
});
test('the question holds facts only: no store text, no digits that are not ours', () => {
  const q = questionFor(report);
  assert.match(q.user, /\{f1\} = 40% of colours on sale \| \{f1.move\} = fell by 10 points/);
  assert.ok(!/http|title|Men's/i.test(q.user));
});

const run = (o = {}) => writeReport({ files: world(10), today: '2027-01-07', now: 'now', ...o });
const says = (...list) => { const calls = []; const ask = async (q) => { calls.push(q); const a = list[Math.min(calls.length, list.length) - 1]; if (a instanceof Error) throw a; return { text: a, modelId: 'test-model' }; }; return { ask, calls }; };
const cut = Object.assign(new Error('No model gave a complete answer.'), { answered: true });

test('every bad answer ends in the fixed sentences, after one more try', async () => {
  for (const a of [answer('{f1.name}: 12.'), answer('{f1.name} rose.'), answer('{f1.name}: {f1}, and it {f1.move} because.'), answer('{f1.name}: {f1}, and it {f1.move}, units sold.'), GOOD.slice(0, 60), cut]) {
    const { ask, calls } = says(a);
    const { report: r } = await run({ ask });
    assert.equal(calls.length, 2); assert.equal(r.by, 'rules'); assert.equal(r.model, null);
    assert.equal(r.points.length, 4); assert.equal(r.points[0].text, report.points[0].text); assert.equal(r.calls.made, 2);
  }
  const none = await run();
  assert.equal(none.report.by, 'rules'); assert.equal(none.report.calls.made, 0);
});
test('a good second answer is used, and the answers of the rules do not come from the AI', async () => {
  const { ask, calls } = says('nonsense', GOOD);
  const { report: r } = await run({ ask, have: { weeks: [1], months: [] } });
  assert.equal(calls.length, 2); assert.equal(r.by, 'ai'); assert.equal(r.model, 'test-model');
  assert.equal(r.answers.Established.answer, 'early'); assert.equal(r.answers.Established.signs.sale.tone, 'good');
});
test('same facts: no new call. At most 2 calls a day', async () => {
  const first = await run({ ask: says(GOOD).ask, have: { weeks: [1], months: [] } });
  const again = says(GOOD);
  const second = await run({ ask: again.ask, previous: first.report, have: { weeks: [1], months: [] } });
  assert.equal(again.calls.length, 0); assert.equal(second.report.by, 'ai'); assert.equal(second.report.points[0].text, first.report.points[0].text);
  const refused = await run({ ask: says('nonsense').ask, have: { weeks: [1], months: [] } });
  const later = says(GOOD);
  assert.equal((await run({ ask: later.ask, previous: refused.report, have: { weeks: [1], months: [] } })).report.by, 'rules');
  assert.equal(later.calls.length, 0);
  const full = says(GOOD); // other facts, but the two calls of the day are used
  await run({ ask: full.ask, files: world(11), previous: { ...refused.report, calls: { date: '2027-01-07', made: 2 } }, have: { weeks: [1], months: [] } });
  assert.equal(full.calls.length, 0);
  const next = says(GOOD);
  await run({ ask: next.ask, files: world(11, 9), today: '2027-01-08', previous: refused.report, have: { weeks: [1], months: [] } });
  assert.equal(next.calls.length, 1);
});
test('a connection problem may be tried again later the same day', async () => {
  const down = says(new Error('connection problem'));
  const first = await run({ ask: down.ask, have: { weeks: [1], months: [] } });
  assert.equal(first.report.tried, false);
});
test('finished weeks and months are written once, also after a missed run, and never again', async () => {
  const { copies, report: r } = await run({ files: world(30) });
  assert.deepEqual(copies.map((c) => c.name), ['reports/week-01.json', 'reports/week-02.json', 'reports/week-03.json', 'reports/week-04.json', 'reports/month-1.json']);
  assert.deepEqual(r.copies, { weeks: [1, 2, 3, 4], months: [1] });
  assert.equal(copies[4].data.weeks.length, 4); assert.equal(copies[4].data.answers.Established.answer, 'better'); assert.equal(copies[4].data.answers.Newer.answer, 'worse');
  assert.equal((await run({ files: world(30), have: { weeks: [1, 2, 3, 4], months: [1] } })).copies.length, 0);
  assert.equal((await run({ files: world(7) })).copies.length, 0); // the last day of a week can still be read again
  const day7 = await run({ files: world(7), today: '2027-01-04', ask: says(GOOD).ask });
  const day8 = says(GOOD);
  const next = await run({ files: world(8), today: '2027-01-05', previous: day7.report, ask: day8.ask });
  assert.equal(next.copies[0].data.by, 'ai'); assert.equal(next.copies[0].data.points[0].text, day7.report.points[0].text);
  assert.equal(day8.calls.length, 1); // only for the new day
});
