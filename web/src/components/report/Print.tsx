import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// A4 landscape with 8 mm around it, in the pixels a browser prints with.
const WIDE = 1062, HIGH = 733;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

/** Makes each page as large as fits on one sheet. A wider page gets lower, so we try a few widths. */
async function fit(root: HTMLElement) {
  for (const sheet of root.querySelectorAll<HTMLElement>('[data-sheet]')) {
    const page = sheet.firstElementChild as HTMLElement;
    let size = 1;
    for (let i = 0; i < 8; i++) {
      page.style.width = `${WIDE / size}px`; page.style.transform = `scale(${size})`;
      await frame(); await frame();
      const need = page.scrollHeight * size;
      if (need <= HIGH) break;
      size *= Math.max(0.8, Math.min(0.985, HIGH / need + 0.01));
    }
  }
}

/** The pages for "Save as PDF". They live beside the site, out of sight, and only the printer shows them. */
export function PrintPages({ title, pages, onDone }: { title: string; pages: { key: string; name: string; view: ReactNode }[]; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let on = true; const before = document.title;
    const done = () => { if (!on) return; on = false; document.documentElement.classList.remove('printing'); document.title = before; onDone(); };
    (async () => {
      await document.fonts?.ready; await pause(60);
      const el = root.current; if (!el || !on) return;
      const photos = [...el.querySelectorAll('img')]; photos.forEach((p) => { p.loading = 'eager'; });
      await Promise.race([Promise.all(photos.map((p) => p.decode().catch(() => {}))), pause(6000)]);
      await fit(el); if (!on) return;
      document.documentElement.classList.add('printing'); document.title = title;
      window.addEventListener('afterprint', done, { once: true });
      window.print();
    })();
    return () => { on = false; window.removeEventListener('afterprint', done); document.documentElement.classList.remove('printing'); document.title = before; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div ref={root} className="print-root" aria-hidden>
      {pages.map((p, i) => (
        <div key={p.key} data-sheet className="sheet" style={{ width: WIDE, height: HIGH }}>
          <div className="sheet-page">
            <div className="mb-3 flex items-center justify-between rounded-xl bg-navy px-4 py-2 text-white"><span className="text-title font-bold">Nike Shelf Tracker</span><span className="text-text font-semibold">{p.name}</span></div>
            {p.view}
            <div className="mt-2 flex justify-between text-label text-grey"><span>We track prices and sizes, not sales. Shoe photos belong to the brands and stores.</span><span className="tnum">Page {i + 1} of {pages.length}</span></div>
          </div>
        </div>
      ))}
    </div>, document.body);
}
