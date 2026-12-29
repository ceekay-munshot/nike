import test from 'node:test';
import assert from 'node:assert/strict';
import { isFullAnswer, labelsInAnswer, numberIn, readAll, readLabels, typeOfWords } from '../scripts/lib/shopper-labels.mjs';
import { fixture } from './helpers.mjs';

const answer = fixture('footlocker-label-answer.txt'), champs = fixture('champs-label-answer.txt');

test("Foot Locker's own answer: both kinds of label, each with its number and period, and no other badge", () => {
  const found = labelsInAnswer(answer);
  assert.deepEqual(found.map((l) => [l.type, l.count, l.minutes, l.sku]), [['bought', 528, 10080, '2288001M'], ['cart', 331, 1380, '2288001M']]);
  assert.equal(found[0].words, 'IN DEMAND 528 purchased in the last 7 days');
  assert.equal(isFullAnswer(answer), true);
  assert.deepEqual(labelsInAnswer(champs).map((l) => [l.type, l.count]), [['bought', 263]]);
  assert.deepEqual(labelsInAnswer('not json'), []);
});
test('The number and the visible words must agree, else the label is doubtful', () => {
  const answers = labelsInAnswer(answer);
  const good = readLabels({ answers, visible: ['IN DEMAND 528 purchased in the last 7 days', '331 Added to cart in the last 24 hours'], sku: '2288001M' });
  assert.deepEqual([good.bought.count, good.bought.doubtful, good.cart.count, good.cart.doubtful], [528, undefined, 331, undefined]);
  const other = readLabels({ answers, visible: ['IN DEMAND 527 purchased in the last 7 days'], sku: '2288001M' });
  assert.match(other.bought.why, /words say 527, the answer says 528/);
  assert.match(other.cart.why, /words were not on the page/);
  assert.equal(readLabels({ answers: [], visible: ['98 Added to cart in the last 24 hours'], sku: 'X' }).cart.doubtful, true);
  assert.equal(readLabels({ answers: [{ ...answers[0], minutes: 1440 }], visible: [answers[0].words], sku: '2288001M' }).bought.doubtful, true);
});
test('The label of another shoe on the page is not ours, and no label is no number, never 0', () => {
  assert.deepEqual(readLabels({ answers: labelsInAnswer(answer), visible: [], sku: 'W2288111' }), {});
  assert.deepEqual([numberIn('1,987 purchased'), numberIn('Best Seller'), typeOfWords('Best Seller')], [1987, null, null]);
});

/** A made-up store that shows labels only to some visits. visits: does visit 1, 2, 3 ... see them? */
const store = (visits, labelled) => {
  let visit = 0; const log = [];
  return { log, open: async (shoe, fresh) => { if (fresh) visit++; log.push(`${shoe.code}${visit}`); return { status: visits[visit - 1] && labelled.includes(shoe.code) ? 'ok' : 'not_shown', readAt: 'now' }; } };
};
const shoes = ['A', 'B', 'C'].map((code) => ({ code }));
test('"Label not shown" counts only in a visit that is shown labels on other shoes', async () => {
  const one = store([false, false, true], ['A', 'C']);
  const got = await readAll(shoes, one.open);
  assert.deepEqual([...got.rows].map(([c, r]) => [c, r.status]), [['A', 'ok'], ['B', 'not_shown'], ['C', 'ok']]);
  assert.deepEqual(one.log, ['A1', 'A2', 'A3', 'B3', 'C3']); // the third visit sees labels, so it is kept for all shoes
});
test('When the first shoe has lost its label, a later one finds the right visit and the unsure ones are read again', async () => {
  const one = store([false, false, false, false, true, true], ['B']);
  const got = await readAll(shoes, one.open);
  assert.deepEqual([...got.rows].map(([c, r]) => [c, r.status]), [['A', 'not_shown'], ['B', 'ok'], ['C', 'not_shown']]);
  assert.deepEqual(one.log, ['A1', 'A2', 'A3', 'A4', 'A5', 'B6', 'C6', 'A6']);
});
test('When no visit is shown any label, we cannot tell: that is a failed reading, not "label not shown"', async () => {
  const got = await readAll(shoes, store([], []).open);
  assert.deepEqual([...got.rows.values()].map((r) => r.status), ['error', 'error', 'error']);
});
