// The strict check of an AI answer. The AI may only write small connecting words and placeholders such as {f1.name}, {f1} and
// {f1.move}. Our code fills in every name, number and movement word. Anything else is refused, and the fixed sentences are used.
import { parseJson } from './bedrock.mjs';

export const MOST_WORDS = 16;
const words = (s) => new Set(s.trim().split(/\s+/));
const NOT_ALLOWED = [
  ['a number in words', words('zero one two three four five six seven eight nine ten eleven twelve dozen twenty thirty forty fifty hundred thousand million half halves third thirds quarter quarters twice double doubled triple tripled percent once both several many few all none every most majority minority')],
  ['a movement word', words('rise rises rose risen rising fall falls fell fallen falling drop drops dropped dropping decline declines declined declining increase increases increased increasing decrease decreases decreased decreasing up down upward downward higher lower high low highest lowest more less fewer least grow grows grew grown growing growth shrink shrinks shrank shrinking climb climbs climbed slip slips slipped slide slid jump jumps jumped surge surged gain gains gained gaining lose loses lost losing loss improve improves improved improving improvement better worse worsen worsened best worst steady steadily stable stabilise stabilised stabilising stabilize flat unchanged same hold holds held stay stays stayed remain remains remained still move moves moved moving movement change changes changed changing trend trends momentum recover recovers recovered recovery rebound bounce ease eased easing cut cuts reach reached reaches entered left')],
  ['a reason', words('because due since thanks result results resulted driven drive drives driving cause causes caused causing owing reason reasons why led lead leads leading helped helps boosted so therefore hence thus after following amid as given season seasonal holiday holidays christmas january winter clearance promotion promotions strategy')],
  ['a claim about sales', words('sell sells sold selling sale sales seller sellers bestseller bestselling unit units pair pairs revenue revenues income profit profits earnings demand buyers buyer customers customer shoppers shopper consumers consumer buy buying bought purchase purchases purchased popular popularity orders ordered traffic share market')],
  ['a "no" or a judgement', words("not no never without nor neither hardly barely nearly almost only just even already good great bad poor strong weak healthy unhealthy impressive disappointing success successful failure worrying concerning positive negative encouraging excellent solid sharply slightly significantly notably dramatically likely probably expected expect will should could may might must suggests suggest signals signal shows proves means don't doesn't didn't isn't aren't wasn't hasn't haven't can't won't")],
  ['a name outside a placeholder', words('nike adidas balance jordan air force dunk samba gazelle classic classics newer rival rivals champs footlocker foot locker palace dtlr dick dicks')],
];
// The lists above give a clear reason in the log. This short list is the real gate: any word that is not on it is refused.
const ALLOWED = words('now at with and this it is has stands today week so far here the a an in on of its for currently while we see');
const START = /^\{[a-z]\d+\.name\}: /;
const TOKEN = /\{([a-z]\d+)(?:\.(name|move|when))?\}/g;

/** Checks and fills one text. `known` maps an id to { name, value, move, when }. Returns { text, used } or { problem }. */
export function checkText(raw, known) {
  if (typeof raw !== 'string' || !raw.trim()) return { problem: 'an empty text' };
  const tokens = [...raw.matchAll(TOKEN)].map((m) => ({ id: m[1], part: m[2] || 'value', at: m[0] }));
  const bare = raw.replace(TOKEN, ' ');
  if (/[{}]/.test(bare)) return { problem: 'an unknown placeholder' };
  for (const t of tokens) if (!known.get(t.id)?.[t.part]) return { problem: `an unknown placeholder ${t.at}` };
  if (/\d/.test(bare)) return { problem: 'a digit' };
  for (const w of bare.toLowerCase().replace(/[’`]/g, "'").match(/[a-z']+/g) || []) for (const [what, list] of NOT_ALLOWED) if (list.has(w)) return { problem: `${what} ("${w}")` };
  for (const w of bare.toLowerCase().match(/[a-z'’]+/g) || []) if (!ALLOWED.has(w)) return { problem: `a word that is not allowed ("${w}")` };
  if (/[^A-Za-z .,:;'’()-]/.test(bare.replace(/[–—\n]/g, '-'))) return { problem: 'a sign that is not allowed' };
  if (!START.test(raw.trim())) return { problem: 'another start than "{name}: "' };
  // every number and movement must follow the name it belongs to
  let subject = null;
  for (const t of tokens) { if (t.part === 'name') subject = t.id; else if (t.id !== subject) return { problem: `${t.at} does not follow its own name` }; }
  const used = [...new Set(tokens.map((t) => t.id))];
  if (!used.length) return { problem: 'no fact in it' };
  for (const id of used) {
    const parts = tokens.filter((t) => t.id === id).map((t) => t.part);
    if (known.get(id).move && !parts.includes('move')) return { problem: `it leaves out the movement of {${id}}` };
    if (!parts.includes('value') && !parts.includes('move')) return { problem: `it says nothing about {${id}}` };
  }
  let text = raw.replace(TOKEN, (_, id, part) => known.get(id)[part || 'value']).replace(/\s+/g, ' ').trim();
  text = text[0].toUpperCase() + text.slice(1);
  if (!/[.]$/.test(text)) text += '.';
  if (text.split(' ').length > MOST_WORDS) return { problem: `more than ${MOST_WORDS} words` };
  return { text, used };
}

/** Checks the whole answer. All of it is accepted, or none of it. `report` comes from reportAt(). */
export function checkAnswer(answer, report) {
  const data = parseJson(answer);
  if (!data || typeof data !== 'object') return { problem: 'the answer is not complete' };
  if (!Array.isArray(data.points) || data.points.length < Math.min(3, report.facts.length) || data.points.length > 4) return { problem: 'not 3 or 4 points' };
  const known = new Map(report.facts.map((f) => [f.id, f.words]));
  const points = [], seen = new Set();
  for (const raw of data.points) {
    const r = checkText(raw, known);
    if (r.problem) return { problem: `a point has ${r.problem}` };
    if (r.used.length !== 1) return { problem: 'a point mixes two facts' };
    const time = report.facts.find((f) => f.id === r.used[0]).weekly ? 'today' : 'week';
    if (new RegExp(`\\b${time}\\b`, 'i').test(raw)) return { problem: `a point has the wrong time word ("${time}")` };
    if (seen.has(r.used[0])) return { problem: 'the same fact twice' };
    seen.add(r.used[0]);
    points.push({ fact: r.used[0], text: r.text });
  }
  if (!report.linesFromAi) return { points, lines: null };
  const lines = {};
  for (const [group, field] of [['Established', 'classics'], ['Newer', 'newer']]) {
    const r = checkText(data[field], new Map(report.groups[group].facts.map((f) => [f.id, f.words])));
    if (r.problem) return { problem: `the line "${field}" has ${r.problem}` };
    if (/\b(today|week)\b/i.test(data[field])) return { problem: `the line "${field}" has a wrong time word` };
    lines[group] = r.text;
  }
  return { points, lines };
}

const list = (facts) => facts.map(({ id, words: w, weekly }) => [`{${id}.name} = ${w.name}`, w.value && `{${id}} = ${w.value}`, w.move && `{${id}.move} = ${w.move}`, w.when && `{${id}.when} = ${w.when}`, weekly !== undefined && `time word: ${weekly ? 'this week' : 'today'}`].filter(Boolean).join(' | ')).join('\n');
/** What the AI gets: rules and a list of facts. No text from a store page is ever in it. */
export function questionFor(report) {
  const lines = report.linesFromAi;
  return {
    system: `You put facts into very short, plain English sentences for a dashboard about shoe prices.
You never write a name, a number or a movement yourself. You write placeholders, and a program fills them in.
Rules for every sentence:
- Write only placeholders from the list and small connecting words. Allowed words: ${[...ALLOWED].join(', ')}. Any other word is refused.
- Start with the {..name} placeholder and a colon, for example "{f1.name}: ". A {..} or {..move} placeholder must follow the name with the same letter and number.
- If a fact has a .move placeholder, you must use it. {..move} is a verb with its number, for example "fell by 5 points". Write "it {f1.move}", never "has {f1.move}".
- If you say when, use only the time word given for that fact.
- At most ${MOST_WORDS} words after the placeholders are filled in, so keep your own words to about four.
- No digits, no numbers in words, no words for up, down, more, less, better or the same, no reasons, no judgement, no "not".
- Nothing about units, buyers, demand, revenue or popularity. We only see prices and sizes on store pages.
Good: "{f1.name}: {f1}, and it {f1.move} {f1.when}."  Good without a move: "{f2.name}: {f2} today." or "{f2.name}: {f2} this week."
Answer with JSON only.`,
    user: `Facts for the points, most important first:\n${list(report.facts)}\n\nWrite 3 or 4 points, each about one different fact. Choose the facts an investor in Nike needs first.${lines ? `\n\nFacts for the line about Nike classics:\n${list(report.groups.Established.facts)}\n\nFacts for the line about Nike newer shoes:\n${list(report.groups.Newer.facts)}\n\nWrite one line for each of the two, with one or two of its own facts.` : ''}\n\nAnswer: {"points": ["...", "...", "..."]${lines ? ', "classics": "...", "newer": "..."' : ''}}`,
  };
}
