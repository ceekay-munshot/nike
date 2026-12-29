import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

const NONE = { below: 0, right: 0, left: 0 };
/** A box that scrolls inside a card and says so: a soft fade at the edge and "9 more below". A click on the words scrolls on. */
export function ScrollBox({ children, maxHeight, className = '', newestFirst = false }: { children: ReactNode; maxHeight?: number; className?: string; newestFirst?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(NONE);
  useEffect(() => {
    const el = box.current; if (!newestFirst || !el) return;
    const day = el.querySelector<HTMLElement>('[data-newest]'); // empty boxes for days to come stay out of sight
    el.scrollLeft = day ? el.scrollLeft + day.getBoundingClientRect().right - el.getBoundingClientRect().left - el.clientWidth : el.scrollWidth;
  }, [newestFirst]);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const look = () => {
      const view = el.getBoundingClientRect(), bottom = view.top + el.clientHeight, side = view.left + el.clientWidth;
      const down = el.scrollHeight - el.clientHeight - el.scrollTop > 6, newest = el.querySelector('[data-newest]'), right = newest ? newest.getBoundingClientRect().right > side + 6 : el.scrollWidth - el.clientWidth - el.scrollLeft > 6, left = newestFirst && el.scrollLeft > 6;
      const heads = [...el.querySelectorAll<HTMLElement>('thead th')], first = heads[0]?.getBoundingClientRect().right ?? view.left;
      const count = (list: Element[], hidden: (r: DOMRect) => boolean) => Math.max(1, list.filter((x) => hidden(x.getBoundingClientRect())).length);
      const next = { below: down ? count([...el.querySelectorAll('tbody tr')], (r) => r.bottom > bottom + 4) : 0, right: right ? (heads.length ? count(heads, (r) => r.right > side + 4) : -1) : 0, left: left ? count(heads.slice(1), (r) => r.left < first - 4) : 0 };
      setMore((m) => (m.below === next.below && m.right === next.right && m.left === next.left ? m : next));
    };
    look();
    const ro = new ResizeObserver(look); ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild);
    el.addEventListener('scroll', look, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener('scroll', look); };
  }, [newestFirst, children]);
  const go = (x: number, y: number) => box.current?.scrollBy({ left: x * box.current.clientWidth * 0.7, top: y * box.current.clientHeight * 0.7, behavior: 'smooth' });
  const pill = 'pointer-events-auto inline-flex items-center gap-1 rounded-full border border-black/10 bg-white px-2.5 py-1 text-label font-semibold text-brand shadow-card transition hover:border-brand/40';
  return (
    <div className="relative min-h-0 min-w-0">
      <div ref={box} data-scroll className={`thin-scroll min-h-0 overflow-auto ${className}`} style={{ maxHeight }} tabIndex={-1}>{children}</div>
      {more.below > 0 && <span aria-hidden className="pointer-events-none absolute inset-x-px bottom-px z-20 h-16 rounded-b-xl bg-gradient-to-t from-white via-white/80 to-transparent print:hidden" />}
      {more.right !== 0 && <span aria-hidden className="pointer-events-none absolute inset-y-px right-px z-20 w-10 rounded-r-xl bg-gradient-to-l from-white via-white/70 to-transparent print:hidden" />}
      {(more.below > 0 || more.right !== 0 || more.left > 0) && (
        <div data-more className={`pointer-events-none z-30 flex justify-center gap-2 print:hidden ${more.below > 0 ? 'absolute inset-x-0 bottom-2' : 'mt-2'}`}>
          {more.left > 0 && <button type="button" tabIndex={-1} onClick={() => go(-1, 0)} className={pill}><ChevronLeft size={14} />{more.left} more to the left</button>}
          {more.below > 0 && <button type="button" tabIndex={-1} onClick={() => go(0, 1)} className={pill}>{more.below} more below<ChevronDown size={14} /></button>}
          {more.right !== 0 && <button type="button" tabIndex={-1} onClick={() => go(1, 0)} className={pill}>{more.right > 0 ? `${more.right} more` : 'More'} to the right<ChevronRight size={14} /></button>}
        </div>
      )}
    </div>
  );
}
