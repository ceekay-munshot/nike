import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface TabDef<T extends string = string> { key: T; label: string; icon?: LucideIcon }

function useArrows<T extends string>(tabs: TabDef<T>[], active: T, onChange: (t: T) => void) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKeyDown = (e: KeyboardEvent) => {
    const at = tabs.findIndex((t) => refs.current[t.key] === document.activeElement);
    const i = at >= 0 ? at : tabs.findIndex((t) => t.key === active);
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault();
    const next = tabs[(n + tabs.length) % tabs.length].key;
    onChange(next); refs.current[next]?.focus();
  };
  return { refs, onKeyDown };
}

/** Main tabs: icon, label, thick underline. */
export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: TabDef<T>[]; active: T; onChange: (t: T) => void }) {
  const { refs, onKeyDown } = useArrows(tabs, active, onChange);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = refs.current[active]; const s = bar.current; if (b && s) s.scrollTo({ left: b.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); }, [active, refs]);
  return (
    <div ref={bar} role="tablist" aria-label="Main tabs" onKeyDown={onKeyDown} className="no-bar relative flex gap-1 overflow-x-auto">
      {tabs.map((t) => {
        const on = t.key === active; const Icon = t.icon;
        return (
          <button key={t.key} ref={(el) => { refs.current[t.key] = el; }} type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.key)}
            className={`group relative flex shrink-0 items-center gap-2 px-3 py-3 text-text font-semibold transition sm:px-4 ${on ? 'text-brand' : 'text-grey hover:text-ink'}`}>
            {Icon && <Icon size={17} strokeWidth={2.3} className={on ? '' : 'opacity-75'} />}
            <span className="whitespace-nowrap">{t.label}</span>
            <span className={`absolute inset-x-2 bottom-0 h-[4px] rounded-t-full transition-all ${on ? 'bg-gradient-to-r from-[#1b5fb5] to-[#4b2bbf]' : 'opacity-0 group-hover:bg-faint group-hover:opacity-100'}`} />
          </button>
        );
      })}
    </div>
  );
}

/** Sub-tabs as pills. */
export function SubTabs<T extends string>({ tabs, active, onChange }: { tabs: TabDef<T>[]; active: T; onChange: (t: T) => void }) {
  const { refs, onKeyDown } = useArrows(tabs, active, onChange);
  return (
    <div role="tablist" aria-label="Views" onKeyDown={onKeyDown} className="mb-4 flex flex-wrap gap-2">
      {tabs.map((t) => {
        const on = t.key === active; const Icon = t.icon;
        return (
          <button key={t.key} ref={(el) => { refs.current[t.key] = el; }} type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.key)}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-text font-semibold transition ${on ? 'border-transparent bg-brand text-white shadow-card' : 'border-black/10 bg-white text-slate hover:border-brand/40'}`}>
            {Icon && <Icon size={16} strokeWidth={2.3} />}{t.label}
          </button>
        );
      })}
    </div>
  );
}
