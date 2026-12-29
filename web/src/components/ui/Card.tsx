import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`flex min-w-0 flex-col rounded-2xl border border-black/[0.05] bg-white p-4 shadow-card sm:p-5 ${className}`}>{children}</section>;
}

/** A short question as title, at most one short line under it. */
export function CardHeader({ icon: Icon, title, line, right, accent = '#1b5fb5' }: { icon: LucideIcon; title: ReactNode; line?: ReactNode; right?: ReactNode; accent?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${accent}17`, color: accent }}><Icon size={18} strokeWidth={2.3} /></span>
        <div className="min-w-0">
          <h3 className="text-title font-bold text-ink">{title}</h3>
          {line && <p className="text-label text-grey">{line}</p>}
        </div>
      </div>
      {right && <div className="flex max-w-full flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function Badge({ children, tone = 'grey' }: { children: ReactNode; tone?: 'grey' | 'blue' | 'gold' | 'green' | 'red' | 'pink' }) {
  const t = { grey: 'bg-[#e9edf4] text-slate', blue: 'bg-[#dfeafb] text-[#134a90]', gold: 'bg-[#fff0c2] text-[#6b4a00]', green: 'bg-[#dcf5e6] text-[#0b5a2a]', red: 'bg-[#fde3e3] text-[#97191a]', pink: 'bg-[#fbe3ee] text-[#8c2456]' }[tone];
  return <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-label font-medium ${t}`}>{children}</span>;
}

/** An icon and one friendly line, for places with nothing to show yet. */
export function Empty({ icon: Icon, children, className = '' }: { icon: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-1 flex-col items-center justify-center gap-3 rounded-xl bg-soft px-6 py-10 text-center ${className}`}>
      <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-brand shadow-card"><Icon size={22} strokeWidth={2.2} /></span>
      <p className="max-w-md text-text text-slate">{children}</p>
    </div>
  );
}

export const Loading = () => <div className="grid gap-4" aria-label="Loading">{[180, 360].map((h) => <div key={h} className="animate-pulse rounded-2xl bg-white/70 shadow-card" style={{ height: h }} />)}</div>;
