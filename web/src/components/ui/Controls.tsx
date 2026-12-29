import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { Photo } from './Photo';

export interface Option<T extends string = string> { value: T; label: string; hint?: string; color?: string; photo?: string | null; group?: string; find?: string }

/** Dropdown that works by mouse, touch and keyboard (arrows, Home, End, Enter, Esc, typing). Long names wrap, they are never cut. */
export function Dropdown<T extends string>({ value, options, onChange, label, width = 220, searchable = false }: { value: T; options: Option<T>[]; onChange: (v: T) => void; label: string; width?: number | string; searchable?: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const typed = useRef({ text: '', time: 0 });
  const id = useId();
  const current = options.find((o) => o.value === value);
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return options.filter((o) => { const text = `${o.label} ${o.hint || ''} ${o.group || ''} ${o.find || ''}`.toLowerCase(); return words.every((w) => text.includes(w)); });
  }, [options, query]);

  const openIt = () => { setQuery(''); setAt(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const close = (focus = true) => { setOpen(false); if (focus) button.current?.focus(); };
  const pick = (o?: Option<T>) => { if (o) { onChange(o.value); close(); } };

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    (searchable ? input.current : list.current)?.focus({ preventScroll: true });
    return () => document.removeEventListener('pointerdown', away);
  }, [open, searchable]);
  useEffect(() => {
    const ul = list.current; const li = ul?.querySelector<HTMLElement>(`[data-i="${at}"]`);
    if (!open || !ul || !li) return;
    if (li.offsetTop < ul.scrollTop) ul.scrollTop = li.offsetTop - 28;
    else if (li.offsetTop + li.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = li.offsetTop + li.offsetHeight - ul.clientHeight + 4;
  }, [open, at]);

  const onKey = (e: KeyboardEvent) => {
    const move = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[e.key];
    if (move) { e.preventDefault(); setAt((i) => Math.min(shown.length - 1, Math.max(0, i + move))); }
    else if (e.key === 'Home' && !searchable) { e.preventDefault(); setAt(0); }
    else if (e.key === 'End' && !searchable) { e.preventDefault(); setAt(shown.length - 1); }
    else if (e.key === 'Enter' || (e.key === ' ' && !searchable)) { e.preventDefault(); pick(shown[at]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') setOpen(false);
    else if (!searchable && e.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.time < 700 ? typed.current.text : '') + e.key.toLowerCase(), time: now };
      const hit = shown.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) setAt(hit);
    }
  };

  return (
    <div className="relative max-w-full" ref={box} style={{ width }}>
      <span id={`${id}l`} className="mb-1 block text-label font-medium text-grey">{label}</span>
      <button ref={button} type="button" aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`${id}l ${id}b`} id={`${id}b`} onClick={() => (open ? close() : openIt())}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); openIt(); } }}
        className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-black/10 bg-white px-3 py-1.5 text-left text-text font-semibold text-ink shadow-sm transition hover:border-brand/40 hover:shadow">
        <span className="flex min-w-0 items-center gap-2">
          {current?.color && <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: current.color }} />}
          {current?.photo !== undefined && <Photo src={current.photo} name="" size={32} />}
          <span className="min-w-0">{current?.label ?? 'Choose'}{current?.hint && <span className="block text-label font-normal text-grey">{current.hint}</span>}</span>
        </span>
        <ChevronDown size={16} className={`shrink-0 text-grey transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="anim-fade absolute z-40 mt-1.5 w-full min-w-[200px] overflow-hidden rounded-xl border border-black/10 bg-white shadow-pop" onKeyDown={onKey}>
          {searchable && (
            <div className="flex items-center gap-2 border-b border-line px-3 py-2">
              <Search size={16} className="shrink-0 text-grey" />
              <input ref={input} value={query} onChange={(e) => { setQuery(e.target.value); setAt(0); }} placeholder="Type a shoe, colour or code" role="combobox" aria-expanded aria-controls={`${id}u`} aria-activedescendant={shown[at] ? `${id}o${at}` : undefined} aria-label={`Search: ${label}`}
                className="w-full bg-transparent text-text text-ink outline-none placeholder:text-grey" />
            </div>
          )}
          <ul ref={list} id={`${id}u`} role="listbox" tabIndex={searchable ? -1 : 0} aria-labelledby={`${id}l`} aria-activedescendant={shown[at] ? `${id}o${at}` : undefined} className="thin-scroll relative max-h-[340px] overflow-auto py-1 outline-none">
            {shown.map((o, i) => (
              <li key={o.value}>
                {o.group && o.group !== shown[i - 1]?.group && <div className="px-3 pb-1 pt-2 text-label font-semibold text-grey">{o.group}</div>}
                <div id={`${id}o${i}`} data-i={i} role="option" aria-selected={o.value === value} onClick={() => pick(o)} onPointerMove={() => i !== at && setAt(i)}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-text ${i === at ? 'bg-rowA' : ''} ${o.value === value ? 'font-bold text-brand' : 'font-medium text-slate'}`}>
                  <span className="flex min-w-0 items-center gap-2">
                    {o.color && <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: o.color }} />}
                    {o.photo !== undefined && <Photo src={o.photo} name="" size={36} />}
                    <span className="min-w-0">{o.label}{o.hint && <span className="block text-label font-normal text-grey">{o.hint}</span>}</span>
                  </span>
                  {o.value === value && <Check size={16} className="shrink-0" />}
                </div>
              </li>
            ))}
            {!shown.length && <li className="px-3 py-4 text-center text-text text-grey">Nothing found. Try another word.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

const nextKey = (e: KeyboardEvent, n: number, i: number) => ({ ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key]);

/** Switch between a few views of the same thing. Arrow keys move, like radio buttons. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div>
      <span className="mb-1 block text-label font-medium text-grey">{label}</span>
      <div role="radiogroup" aria-label={label} className="inline-flex min-h-[40px] flex-wrap items-center rounded-xl border border-black/10 bg-[#e8eef7] p-[3px]">
        {options.map((o, i) => {
          const on = o.value === value;
          return (
            <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)}
              onKeyDown={(e) => { const n = nextKey(e, options.length, i); if (n !== undefined) { e.preventDefault(); onChange(options[n].value); refs.current[n]?.focus(); } }}
              className={`rounded-[9px] px-3 py-1.5 text-text font-semibold transition ${on ? 'bg-white text-brand shadow-sm' : 'text-slate hover:text-ink'}`}>{o.label}</button>
          );
        })}
      </div>
    </div>
  );
}

/** One row of choices above the charts. */
export const FilterRow = ({ children }: { children: ReactNode }) => <div className="mb-4 flex flex-wrap items-start gap-x-4 gap-y-3">{children}</div>;
