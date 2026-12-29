import { readFootLockerStyleStore, readState, parseCategory } from '../lib/footlocker-page.mjs';
import { rankList } from '../lib/rankings.mjs';
import { saveProof } from '../lib/proof.mjs';

const BEST = '/category/mens/shoes/best.html';

export async function read(store, visitor, job) {
  const out = await readFootLockerStyleStore(store, visitor, job);
  if (job.rankings) {
    const res = await visitor.get(BEST);
    const list = res.kind === 'ok' ? parseCategory(readState(res.text)) : null;
    if (list) saveProof(store.id, 'best-sellers', list);
    out.rankings = list
      ? { status: 'ok', readAt: new Date().toISOString(), url: store.origin + BEST, outOf: list.items.length, positions: rankList(list.items.map((i) => [i])) }
      : { status: res.kind === 'ok' ? 'error' : res.kind, readAt: new Date().toISOString(), url: store.origin + BEST, reason: res.reason || 'The best-seller page opened but showed no products.' };
  }
  return out;
}
