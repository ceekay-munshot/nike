import { useLayoutEffect, useRef, useState } from 'react';

/** Measure a box so a chart can fill it, without a chart library. */
export function useSize<T extends HTMLElement>(fallback = 320) {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || fallback));
    ro.observe(el); setWidth(el.clientWidth || fallback);
    return () => ro.disconnect();
  }, [fallback]);
  return { ref, width };
}

export interface LegendItem { label: string; color: string; round?: boolean; ring?: boolean }
export function Legend({ items, className = '' }: { items: LegendItem[]; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 ${className}`}>
      {items.map((it) => <span key={it.label} className="inline-flex items-center gap-1.5 text-label text-slate"><span className={`h-3 w-3 shrink-0 ${it.round ? 'rounded-full' : 'rounded-[4px]'} border border-black/10`} style={{ background: it.color }} />{it.label}</span>)}
    </div>
  );
}
