import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/** Keeps the keyboard inside an open window, closes on Esc, and gives the keyboard back to where it was. */
export function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      const open = document.querySelectorAll('[data-dialog]');
      if (open[open.length - 1] !== ref.current) return; // only the top window reacts
      if (e.key === 'Escape') { e.preventDefault(); close.current(); }
      if (e.key !== 'Tab' || !ref.current) return;
      const all = [...ref.current.querySelectorAll<HTMLElement>('a[href],button,input,[tabindex="0"]')].filter((x) => x.tabIndex >= 0 && x.offsetParent !== null);
      const first = all[0], last = all[all.length - 1];
      if (!first) return;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }); };
  }, []);
  return ref;
}

export function Panel({ title, sub, color = '#1b5fb5', photo, onClose, children }: { title: ReactNode; sub?: ReactNode; color?: string; photo?: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useDialog(onClose);
  return createPortal(
    <div className="fixed inset-0 z-50 animate-fade-in bg-[#0b1a33]/40" onClick={onClose}>
      <div ref={ref} data-dialog tabIndex={-1} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Details'} onClick={(e) => e.stopPropagation()}
        className="absolute inset-y-0 right-0 flex w-full max-w-[480px] animate-slide-in flex-col bg-[#f6f7fb] shadow-pop outline-none">
        <div className="flex shrink-0 items-center gap-3 px-4 py-3 text-white sm:px-5" style={{ background: color }}>
          {photo}
          <div className="min-w-0 flex-1"><h2 className="text-title font-bold">{title}</h2>{sub && <p className="text-label text-white/90">{sub}</p>}</div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg outline-white transition hover:bg-white/20"><X size={18} /></button>
        </div>
        <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>, document.body);
}
