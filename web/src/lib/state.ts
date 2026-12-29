import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

// --- page address: #/discounts/over-time . The address remembers the tab, the sub-tab and the shoe in the Shoe Finder.
const readHash = () => decodeURIComponent(window.location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
export function useRoute(): [string[], (parts: string[]) => void] {
  const [parts, setParts] = useState(readHash);
  useEffect(() => {
    const on = () => setParts(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((next: string[]) => { window.location.hash = `/${next.map(encodeURIComponent).join('/')}`; }, []);
  return [parts, go];
}

// --- choices (filters, switches) are remembered when changing tabs and on the next visit
const KEY = 'shelf-tracker-choices';
let choices: Record<string, string> = {};
try { choices = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { choices = {}; }
const listeners = new Set<() => void>();
export function setChoice(name: string, value: string) {
  choices = { ...choices, [name]: value };
  try { localStorage.setItem(KEY, JSON.stringify(choices)); } catch { /* private window: remembered until the page closes */ }
  listeners.forEach((l) => l());
}
const listen = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** A remembered choice. A value that no longer exists falls back to the first one. */
export function useChoice<T extends string>(name: string, allowed: readonly T[], first: T = allowed[0]): [T, (v: T) => void] {
  const all = useSyncExternalStore(listen, () => choices);
  const now = all[name] as T;
  return [allowed.includes(now) ? now : first, useCallback((v: T) => setChoice(name, v), [name])];
}
/** Sub-tab: taken from the page address, else the one opened last time. */
export function useSub<T extends string>(tab: string, route: string[], keys: readonly T[], go: (p: string[]) => void): [T, (k: T) => void] {
  const [last, setLast] = useChoice<T>(`sub-${tab}`, keys);
  const now = keys.includes(route[0] as T) ? (route[0] as T) : last;
  useEffect(() => { if (now !== last) setLast(now); }, [now, last, setLast]);
  return [now, useCallback((k: T) => { setLast(k); go([tab, k]); }, [tab, go, setLast])];
}

// --- narrow screens
const narrow = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 639px)') : null;
const onWidth = (l: () => void) => { narrow?.addEventListener('change', l); return () => narrow?.removeEventListener('change', l); };
/** True on a phone-sized screen. Only for layouts that CSS alone cannot make. */
export const usePhone = () => useSyncExternalStore(onWidth, () => !!narrow?.matches);
