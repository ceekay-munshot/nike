// Makes report.json and the copies of finished weeks and months. It never throws because of the AI: the fixed sentences are always ready.
import { monthsTo, weekNumber, weekRow, weeksTo } from '../../shared/measure.mjs';
import { MONTH_GROUPS, reportAt } from '../../shared/report.mjs';
import { checkAnswer, questionFor } from './report-check.mjs';

export const MOST_CALLS = 2; // a day
const TRIES = 2; // one try and one more
const id2 = (n) => String(n).padStart(2, '0');
const round = (v) => (v === null || v === undefined ? null : Math.round(v * 1e6) / 1e6);

/**
 *   files     products, families, history, rankings, events, start, date
 *   previous  the report.json that is there now, or null
 *   have      { weeks: [1], months: [] } copies that already exist: they are never written again
 *   ask       async ({ system, user }) => { text, modelId } ; null when there is no key
 *   today     US Eastern date, for the limit of calls a day
 *   remembered, onAnswer   the answers of this run, so that a second start of it does not ask again
 */
export async function writeReport({ files, previous = null, have = { weeks: [], months: [] }, ask = null, today, now = new Date().toISOString(), remembered = [], onAnswer = () => {}, log = () => {} }) {
  let made = Math.max(0, ...[previous, ...remembered].map((r) => (r?.calls?.date === today ? r.calls.made : 0)));
  const written = [...remembered, previous && { key: previous.key, by: previous.by, points: previous.points, lines: previous.lines, model: previous.model, writtenAt: previous.writtenAt, tried: previous.tried, calls: previous.calls }].filter(Boolean);
  const done = new Map();

  async function textFor(date) {
    if (done.has(date)) return done.get(date);
    const report = reportAt({ ...files, date });
    const fixed = { key: report.key, by: 'rules', model: null, writtenAt: now, points: report.points, lines: Object.fromEntries(MONTH_GROUPS.map((g) => [g, report.groups[g].line])), tried: false };
    let out = written.find((w) => w.key === report.key && (w.by === 'ai' || w.tried)); // same facts: no new call
    if (out) log(`${date}: the facts are the same as before, so no new call (${out.by === 'ai' ? 'the AI text stays' : 'fixed sentences'}).`);
    else {
      out = fixed;
      if (!ask) log(`${date}: no Bedrock key, so fixed sentences.`);
      else if (!report.facts.length) log(`${date}: no facts to write about.`);
      else {
        const question = questionFor(report);
        for (let i = 0; i < TRIES && out.by === 'rules'; i++) {
          if (made >= MOST_CALLS) { log(`${date}: the limit of ${MOST_CALLS} calls a day is reached, so fixed sentences.`); break; }
          made += 1;
          let answer = null;
          try { answer = await ask(question); } catch (e) { log(`${date}: call ${made} gave no complete answer. ${e.message}`); fixed.tried ||= !!e.answered; }
          if (answer) {
            fixed.tried = true;
            const r = checkAnswer(answer.text, report);
            if (r.problem) log(`${date}: answer refused: ${r.problem}.`);
            else { out = { ...fixed, by: 'ai', model: answer.modelId, points: r.points, lines: r.lines ?? fixed.lines }; log(`${date}: written by ${answer.modelId}, every check passed.`); }
          }
          onAnswer({ ...out, calls: { date: today, made } });
        }
      }
      written.push(out);
    }
    const { calls, ...text } = out;
    const result = { report, text: { ...text, facts: report.facts.map(({ id, kind, tone, words, weekly, change, group, family, value }) => ({ id, kind, tone, group, family, value: round(value), weekly, direction: change?.direction ?? null, words })) } };
    done.set(date, result);
    return result;
  }

  // Finished weeks and months first: a copy is written once and then never changes. A missed run is caught up here.
  const { start, date } = files;
  const copies = [];
  for (const w of weeksTo(start, date).filter((x) => x.to < date && !have.weeks.includes(x.number))) {
    const { text } = await textFor(w.to);
    copies.push({ name: `reports/week-${id2(w.number)}.json`, data: { kind: 'week', number: w.number, from: w.from, to: w.to, savedAt: now, ...pick(text), points: text.points, facts: text.facts, families: files.products.families.map((f) => weekNumbers(weekRow(files, f.id, w))) } });
  }
  for (const m of monthsTo(start, date).filter((x) => x.to < date && !have.months.includes(x.number))) {
    const { report, text } = await textFor(m.to);
    copies.push({ name: `reports/month-${m.number}.json`, data: { kind: 'month', number: m.number, from: m.from, to: m.to, savedAt: now, ...pick(text), answers: answersOf(report, text), weeks: weeksTo(start, m.to).filter((w) => w.from >= m.from).map((w) => ({ number: w.number, from: w.from, to: w.to, onSale: Object.fromEntries(files.products.groups.map((g) => [g, round(weekNumber({ ...files, measure: 'sale', scope: { group: g } }, w).value)])) })) } });
  }
  const { report, text } = await textFor(date);
  return {
    copies,
    report: {
      updatedAt: now, date, day: report.day, ...text, answers: answersOf(report, text),
      week: { number: report.week.number, from: report.week.from, to: report.week.to, finished: report.week.finished },
      month: { number: report.month.number, from: report.month.from, to: report.month.to, finished: report.month.finished },
      calls: { date: today, made },
      copies: { weeks: numbers(have.weeks, copies, 'week'), months: numbers(have.months, copies, 'month') },
    },
  };
}
const pick = ({ key, by, model, writtenAt }) => ({ key, by, model, writtenAt });
const answersOf = (report, text) => Object.fromEntries(MONTH_GROUPS.map((g) => { const { signs, answer } = report.groups[g]; return [g, { answer, line: text.lines[g], signs: { sale: { tone: signs.sale.tone, points: signs.sale.points }, rivals: { tone: signs.rivals.tone, points: signs.rivals.points }, page: { tone: signs.page.tone, up: signs.page.up, down: signs.page.down } } }]; }));
const weekNumbers = (r) => ({ family: r.family, onSale: round(r.sale.value), averageDiscount: round(r.discount.value), sizesInStock: round(r.sizes?.value), sizesBack: r.back?.value ?? null, place: round(r.place?.place) });
const numbers = (have, copies, kind) => [...new Set([...have, ...copies.filter((c) => c.data.kind === kind).map((c) => c.data.number)])].sort((a, b) => a - b);
