import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Calculator, ExternalLink, Info, Maximize2, Minimize2, Sigma, X } from 'lucide-react';
import type { Calc } from '../lib/calc';
import { useDialog } from './ui/Panel';

/** The small icon beside a main number. */
export function CalcButton({ onClick, light = false, what }: { onClick: () => void; light?: boolean; what: string }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} title="How is this worked out?" aria-label={`How is this worked out? ${what}`}
      className={`inline-grid h-6 w-6 shrink-0 print:hidden place-items-center rounded-md align-middle transition ${light ? 'bg-white/20 text-white outline-white hover:bg-white/40' : 'bg-brand/10 text-brand hover:bg-brand/20'}`}><Calculator size={14} strokeWidth={2.3} /></button>
  );
}

/** The "how is this worked out" window: movable, resizable, with every store, count, date and link behind a number. */
export function CalcSheet({ calc, onClose }: { calc: Calc; onClose: () => void }) {
  const [max, setMax] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const ref = useDialog(onClose);
  useEffect(() => { setMax(false); setPos(null); }, [calc.title]);
  const down = (e: PointerEvent) => {
    if (max || (e.target as HTMLElement).closest('button')) return;
    const r = ref.current!.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => { if (drag.current) setPos({ x: Math.min(window.innerWidth - 90, Math.max(0, e.clientX - drag.current.dx)), y: Math.min(window.innerHeight - 44, Math.max(0, e.clientY - drag.current.dy)) }); };
  const place = max ? { left: '3vw', top: '3vh', width: '94vw', height: '94vh' } : { width: 'min(660px, calc(100vw - 16px))', maxHeight: '84vh', resize: 'both' as const, ...(pos ? { left: pos.x, top: pos.y } : { left: '50%', top: '7vh', transform: 'translateX(-50%)' }) };
  const cell = 'border border-black/[0.08] px-3 py-1.5 align-top';
  return createPortal(
    <div className="fixed inset-0 z-[60] animate-fade-in bg-[#0b1a33]/30" onClick={onClose}>
      <div ref={ref} data-dialog tabIndex={-1} role="dialog" aria-modal="true" aria-label={`How is this worked out? ${calc.title}`} onClick={(e) => e.stopPropagation()} style={place}
        className="absolute flex min-h-[200px] min-w-[290px] flex-col overflow-hidden rounded-xl border border-black/20 bg-white shadow-pop outline-none">
        <div className="flex shrink-0 cursor-move touch-none select-none items-center gap-2 bg-gradient-to-r from-[#1b5fb5] to-[#4b2bbf] px-3 py-2 text-white" onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }}>
          <Sigma size={17} className="shrink-0" strokeWidth={2.4} />
          <div className="min-w-0 flex-1"><div className="text-text font-bold">{calc.title}</div><div className="text-label text-white/90">{calc.sub}</div></div>
          <button type="button" onClick={() => setMax((m) => !m)} aria-label={max ? 'Smaller window' : 'Full window'} className="grid h-8 w-8 place-items-center rounded-lg outline-white transition hover:bg-white/20">{max ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg outline-white transition hover:bg-white/20"><X size={17} /></button>
        </div>
        <div className="thin-scroll min-h-0 flex-1 overflow-auto">
          <div className="border-b border-black/[0.06] bg-[#fff6dc] px-3 py-2"><div className="text-label font-bold text-[#6b4a00]">How it is worked out</div><div className="text-text text-ink">{calc.how}</div></div>
          <table className="w-full border-collapse text-text">
            <thead><tr className="bg-navy text-label text-white"><th className="w-full px-3 py-2 text-left font-semibold">What</th><th className="px-3 py-2 text-right font-semibold">Number</th><th className="px-3 py-2 text-left font-semibold">Read from</th></tr></thead>
            <tbody>
              {calc.rows.map((r, i) => (
                <tr key={i} className={r.kind === 'result' ? 'bg-[#dfeafb]' : r.kind === 'sub' ? 'bg-rowA' : r.kind === 'out' ? 'bg-white text-grey' : 'bg-white'}>
                  <td className={cell}><div className={r.kind === 'result' ? 'text-title font-bold' : r.kind === 'sub' ? 'font-semibold' : ''}>{r.label}</div>{r.detail && <div className="text-label text-grey">{r.detail}</div>}</td>
                  <td className={`${cell} tnum whitespace-nowrap text-right ${r.kind === 'result' ? 'text-title font-bold text-brand' : r.kind === 'out' ? '' : 'font-semibold'}`}>{r.value}</td>
                  <td className={`${cell} text-label`}>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand underline-offset-2 hover:underline sm:whitespace-nowrap">{r.source}<ExternalLink size={12} className="shrink-0" /></a> : r.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {calc.notes.length > 0 && <ul className="space-y-1.5 px-3 py-3 text-label text-slate">{calc.notes.map((n) => <li key={n} className="flex items-start gap-1.5"><Info size={14} className="mt-px shrink-0 text-brand" />{n}</li>)}</ul>}
        </div>
        <div className="hidden shrink-0 select-none border-t border-black/[0.06] px-3 py-1.5 text-label text-grey sm:block">Drag the title bar to move, the corner to resize. Esc closes.</div>
      </div>
    </div>, document.body);
}
