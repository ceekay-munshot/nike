import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DATA = process.env.DATA_DIR || path.join(ROOT, 'public/data');
export const readJson = (file, fallback = null) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; } };
export const readDay = (date) => readJson(path.join(DATA, 'days', `${date}.json`));
export const readAllDays = () => {
  const dir = path.join(DATA, 'days');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().map((f) => readJson(path.join(dir, f)));
};
export const writeData = (name, data) => { const file = path.join(DATA, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${stringify(data)}\n`); };
/** Compact, but one entry per line at the top two levels, so changes are easy to see in GitHub. */
function stringify(data) {
  const block = (v, depth) => {
    if (depth === 0 || v === null || typeof v !== 'object') return JSON.stringify(v);
    const pad = '\n' + ' '.repeat(3 - depth);
    const open = Array.isArray(v) ? '[' : '{';
    const parts = Array.isArray(v) ? v.map((x) => block(x, depth - 1)) : Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}:${block(x, depth - 1)}`);
    return parts.length ? open + pad + parts.join(',' + pad) + '\n' + ' '.repeat(2 - depth) + (open === '[' ? ']' : '}') : open + (open === '[' ? ']' : '}');
  };
  return block(data, 2);
}
