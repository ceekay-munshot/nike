import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Family } from '../types';
import { GROUP } from '../lib/brand';
import { familyPhoto, useApp } from '../lib/app';
import { Marks } from './charts/Hover';
import { Photo } from './ui/Photo';

export interface FoldedRow { f: Family; bar?: number | null; main: ReactNode; more: { label: string; value: ReactNode }[] }
/** Shoe families on a phone: one short row each. A tap opens the rest of the numbers, so nothing has to scroll sideways. */
export function FamilyRows({ rows, right, label }: { rows: FoldedRow[]; right: string; label: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between px-2 text-label text-grey"><span>Tap a shoe for more</span><span className="pr-7">{right}</span></div>
      <Marks label={label} className="space-y-1">{rows.map((r) => <Row key={r.f.id} r={r} />)}</Marks>
    </div>
  );
}
function Row({ r }: { r: FoldedRow }) {
  const { products, openFamily } = useApp();
  const [open, setOpen] = useState(false);
  const color = GROUP[r.f.group].color;
  return (
    <div className="overflow-hidden rounded-xl bg-rowB">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`flex w-full items-center gap-2.5 px-2 py-1.5 text-left transition ${open ? 'bg-rowA' : ''}`}>
        <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: color }} /><Photo src={familyPhoto(products, r.f.id)} name={r.f.name} size={36} />
        <span className="min-w-0 flex-1"><span className="block text-text font-semibold text-ink">{r.f.name}</span>{r.bar !== undefined && <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-[#dde4ef]"><span className="block h-full rounded-full" style={{ width: `${(r.bar ?? 0) * 100}%`, background: color }} /></span>}</span>
        <span className="tnum min-w-[44px] shrink-0 text-right text-title font-bold text-ink">{r.main}</span>
        <ChevronDown size={16} className={`shrink-0 text-grey transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-1.5 px-3 pb-3 pt-2">
          {r.more.map((m) => <div key={m.label} className="grid grid-cols-[92px_1fr] items-center gap-2"><span className="text-label text-grey">{m.label}</span><div className="min-w-0 [&>*]:!justify-start">{m.value}</div></div>)}
          <button type="button" onClick={() => openFamily(r.f.id)} className="text-label font-semibold text-brand underline-offset-2 hover:underline">See its stores and shoes{r.f.familyLevelOnly ? ' (not counted in the group)' : ''}</button>
        </div>
      )}
    </div>
  );
}
