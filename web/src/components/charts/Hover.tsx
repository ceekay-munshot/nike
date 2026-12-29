import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Photo } from '../ui/Photo';

/** What the hover box says: coloured title strip, photo, store, big value, date, one plain meaning. */
export interface Tip { title: string; color: string; photo?: string | null; store?: string; value: string; date?: string; meaning?: string; rows?: { label: string; value: string; color?: string }[]; opens?: boolean }
interface Spot { tip: Tip; owner: Element; x: number; y: number; near: 'pointer' | 'mark'; touch: boolean }

const Ctx = createContext<{ show: (s: Spot) => void; hide: (owner?: Element) => void; owner: () => Element | null }>({ show: () => {}, hide: () => {}, owner: () => null });
// Which way the reader is pointing right now. A tap must open the box first, and only a second tap opens the details.
let input: 'mouse' | 'touch' | 'keys' = 'mouse';

export function HoverProvider({ children }: { children: ReactNode }) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const now = useRef<Spot | null>(null);
  const set = useCallback((s: Spot | null) => { now.current = s; setSpot(s); }, []);
  const api = useMemo(() => ({ show: set, hide: (owner?: Element) => { if (!owner || now.current?.owner === owner) set(null); }, owner: () => now.current?.owner ?? null }), [set]);
  useEffect(() => {
    const down = (e: PointerEvent) => { input = e.pointerType === 'mouse' ? 'mouse' : 'touch'; if (now.current && !(e.target as Element).closest?.('[data-mark]')) set(null); };
    const key = (e: globalThis.KeyboardEvent) => { input = 'keys'; if (e.key === 'Escape') set(null); };
    const gone = () => { if (now.current && input !== 'keys') set(null); };
    const look = () => { if (now.current && !now.current.owner.isConnected) set(null); };
    const timer = window.setInterval(look, 400);
    document.addEventListener('pointerdown', down, true); document.addEventListener('keydown', key, true);
    window.addEventListener('scroll', gone, true); window.addEventListener('resize', gone);
    return () => { window.clearInterval(timer); document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key, true); window.removeEventListener('scroll', gone, true); window.removeEventListener('resize', gone); };
  }, [set]);
  return <Ctx.Provider value={api}>{children}{spot && createPortal(<HoverBox spot={spot} />, document.body)}</Ctx.Provider>;
}

function HoverBox({ spot }: { spot: Spot }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  // Measured first, then placed: above the mark if there is room, else below, and always fully on the screen.
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight, W = document.documentElement.clientWidth, H = window.innerHeight, gap = 8;
    let left: number, top: number;
    if (spot.near === 'pointer') { left = spot.x + 16; if (left + w > W - gap) left = spot.x - w - 16; top = spot.y - h / 3; }
    else { const r = spot.owner.getBoundingClientRect(); left = r.left + r.width / 2 - w / 2; top = r.top - h - 10; if (top < gap) top = r.bottom + 10; }
    setAt({ left: Math.max(gap, Math.min(left, W - w - gap)), top: Math.max(gap, Math.min(top, H - h - gap)) });
  }, [spot]);
  const t = spot.tip;
  return (
    <div ref={ref} role="tooltip" data-hover className="anim-fade pointer-events-none fixed z-[80] w-[264px] max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-black/5 bg-white shadow-pop" style={at ?? { left: 0, top: 0, visibility: 'hidden' }}>
      <div className="flex items-center gap-2 px-3 py-2 text-text font-semibold text-white" style={{ background: t.color }}><span className="h-2 w-2 shrink-0 rounded-full bg-white/90" />{t.title}</div>
      <div className="px-3 py-2.5">
        <div className="flex items-center gap-3">
          {t.photo !== undefined && <Photo src={t.photo} name="" size={56} />}
          <div className="min-w-0">
            {t.store && <div className="text-label text-grey">{t.store}</div>}
            <div className="tnum text-title font-bold text-ink">{t.value}</div>
            {t.date && <div className="tnum text-label text-grey">{t.date}</div>}
          </div>
        </div>
        {t.rows && <div className="mt-2 space-y-0.5">{t.rows.map((r) => (
          <div key={r.label} className="flex items-start justify-between gap-3 text-label"><span className="flex items-center gap-1.5 text-grey">{r.color && <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: r.color }} />}{r.label}</span><span className="tnum shrink-0 font-semibold text-ink">{r.value}</span></div>))}</div>}
        {t.meaning && <p className="mt-2 border-t border-dashed border-black/10 pt-2 text-label text-slate">{t.meaning}</p>}
        {t.opens && spot.touch && <p className="mt-1 text-label font-semibold text-brand">Tap again for details</p>}
      </div>
    </div>
  );
}

type MarkProps = HTMLAttributes<Element> & { 'data-mark': string };
/** Gives any bar, dot, tile or cell its hover box and click, for mouse, tap and keyboard. */
export function useMark() {
  const { show, hide, owner } = useContext(Ctx);
  return useCallback((make: Tip | (() => Tip), open?: () => void): MarkProps => {
    const tip = () => ({ ...(typeof make === 'function' ? make() : make), opens: !!open });
    const first = typeof make === 'function' ? null : make;
    return {
      'data-mark': open ? 'open' : 'look', tabIndex: -1, role: open ? 'button' : 'img',
      'aria-label': first ? [first.title, first.store, first.value, first.meaning].filter(Boolean).join('. ') : undefined,
      onPointerEnter: (e) => { if (e.pointerType === 'mouse') show({ tip: tip(), owner: e.currentTarget, x: e.clientX, y: e.clientY, near: 'pointer', touch: false }); },
      onPointerMove: (e) => { if (e.pointerType === 'mouse') show({ tip: tip(), owner: e.currentTarget, x: e.clientX, y: e.clientY, near: 'pointer', touch: false }); },
      onPointerLeave: (e) => { if (e.pointerType === 'mouse') hide(e.currentTarget); },
      onFocus: (e) => { if (input === 'keys') show({ tip: tip(), owner: e.currentTarget, x: 0, y: 0, near: 'mark', touch: false }); },
      onBlur: (e) => hide(e.currentTarget),
      onClick: (e) => {
        if (input === 'touch' && owner() !== e.currentTarget) { show({ tip: tip(), owner: e.currentTarget, x: 0, y: 0, near: 'mark', touch: true }); return; }
        if (open) { hide(); open(); }
      },
      onKeyDown: (e) => { if (open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); hide(); open(); } },
    };
  }, [show, hide, owner]);
}

/** One Tab stop for a whole chart; the arrow keys then walk from mark to mark. */
export function Marks({ children, className = '', label }: { children: ReactNode; className?: string; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const all = () => [...(ref.current?.querySelectorAll<HTMLElement>('[data-mark]') ?? [])];
  useEffect(() => { const m = all(); if (m.length && !m.some((x) => x.getAttribute('tabindex') === '0')) m[0].setAttribute('tabindex', '0'); });
  const onKeyDown = (e: KeyboardEvent) => {
    const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    const from = (e.target as Element).closest?.('[data-mark]') as HTMLElement | null;
    if (!dir || !from) return;
    e.preventDefault();
    const mid = (x: Element) => { const r = x.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const [x0, y0] = mid(from);
    let best: HTMLElement | null = null, least = Infinity;
    for (const m of all()) {
      if (m === from) continue;
      const [x, y] = mid(m), along = (x - x0) * dir[0] + (y - y0) * dir[1], aside = Math.abs((x - x0) * dir[1]) + Math.abs((y - y0) * dir[0]);
      if (along > 1 && along + aside * 3 < least) { least = along + aside * 3; best = m; }
    }
    if (!best) return;
    from.setAttribute('tabindex', '-1'); best.setAttribute('tabindex', '0'); best.focus();
    best.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  return <div ref={ref} role="group" aria-label={label} className={className} onKeyDown={onKeyDown}>{children}</div>;
}
