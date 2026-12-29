import { Activity, Footprints } from 'lucide-react';
import { daysBetween } from '@shared/measure.mjs';
import type { Health } from '../types';
import { easternTime, todayEastern } from '../lib/format';

export function healthWords(health: Health | null, date: string) {
  const all = Object.values(health?.stores ?? {}); const ok = all.filter((s) => s.ok).length; const old = date ? daysBetween(date, todayEastern()) : 0;
  if (!health) return { tone: 'bg-[#fde3e3] text-[#97191a] border-[#f3b9b9]', dot: '#dc3c3d', text: 'No health data', short: 'No data' };
  if (old > 1) return { tone: 'bg-[#fde3e3] text-[#97191a] border-[#f3b9b9]', dot: '#dc3c3d', text: `No new data for ${old} days`, short: `${old} days old` };
  if (ok < all.length) return { tone: 'bg-[#fff0c2] text-[#6b4a00] border-[#f0d58a]', dot: '#f2a600', text: `${ok} of ${all.length} stores read well`, short: `${ok}/${all.length} stores` };
  return { tone: 'bg-[#dcf5e6] text-[#0b5a2a] border-[#aee3c3]', dot: '#0aac23', text: `All ${all.length} stores read well`, short: `${ok}/${all.length} stores` };
}
export function Header({ updated, day, health, date, onHealth }: { updated?: string; day: number; health: Health | null; date: string; onHealth: () => void }) {
  const h = healthWords(health, date);
  return (
    <header className="border-b border-black/[0.06] bg-white">
      <div className="h-1 w-full bg-gradient-to-r from-[#257de0] via-[#4b2bbf] to-[#f47230]" />
      <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#1b5fb5] to-[#4b2bbf] text-white"><Footprints size={21} strokeWidth={2.2} /></span>
          <div className="min-w-0">
            <h1 className="text-title font-extrabold text-ink">Nike Shelf Tracker</h1>
            <p className="tnum text-label text-grey"><span className="hidden sm:inline">Last updated </span><span className="whitespace-nowrap">{updated ? <><span className="sm:hidden">{easternTime(updated).replace(/ \d{4},/, ',')}</span><span className="hidden sm:inline">{easternTime(updated)}</span></> : 'unknown'}</span><span className="hidden sm:inline"> (US Eastern)</span></p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {day > 0 && <span className="tnum rounded-full bg-[#e9e4fb] px-3 py-1.5 text-label font-semibold text-[#3c2299]">Day {day}</span>}
          <button type="button" onClick={onHealth} aria-label={`Data health: ${h.text}`} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-label font-semibold transition hover:brightness-95 ${h.tone}`}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: h.dot }} /><span className="hidden md:inline">{h.text}</span><span className="md:hidden">{h.short}</span><Activity size={14} className="hidden md:block" />
          </button>
        </div>
      </div>
    </header>
  );
}
