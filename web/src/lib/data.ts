import { useEffect, useState } from 'react';
import type { Files, MonthCopy, WeekCopy } from '../types';

// Each file is fetched once, and only when a tab needs it. A missing or broken file becomes null, never a crash.
type Name = keyof Files;
const cache = new Map<string, Promise<unknown>>();
const ready = new Map<string, unknown>();

function load(name: string) {
  if (!cache.has(name)) {
    cache.set(name, fetch(`${import.meta.env.BASE_URL}data/${name}.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((json) => { const good = json && typeof json === 'object' ? json : null; ready.set(name, good); return good; }));
  }
  return cache.get(name)!;
}

export function useFiles<K extends Name>(...names: K[]): { data: { [P in K]: Files[P] | null }; loading: boolean } {
  const [, again] = useState(0);
  const key = names.join();
  useEffect(() => {
    let on = true;
    Promise.all(key.split(',').map(load)).then(() => { if (on) again((x) => x + 1); });
    return () => { on = false; };
  }, [key]);
  return { data: Object.fromEntries(names.map((n) => [n, ready.get(n) ?? null])) as { [P in K]: Files[P] | null }, loading: names.some((n) => !ready.has(n)) };
}

/** The saved copy of a finished week or month. Pass null when there is none: then nothing is fetched. */
export function useCopy<T extends WeekCopy | MonthCopy>(name: string | null): { copy: T | null; loading: boolean } {
  const [, again] = useState(0);
  useEffect(() => { let on = true; if (name) load(name).then(() => { if (on) again((x) => x + 1); }); return () => { on = false; }; }, [name]);
  return { copy: name ? ((ready.get(name) ?? null) as T | null) : null, loading: !!name && !ready.has(name) };
}
