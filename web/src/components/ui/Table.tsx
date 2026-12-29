import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { ScrollBox } from './ScrollBox';

export interface Column<Row> { key: string; header: ReactNode; align?: 'left' | 'right' | 'center'; width?: number | string; sort?: (r: Row) => number | string | null; render: (r: Row, i: number) => ReactNode; plain?: boolean }

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' };
/** Navy header, striped rows, sorting by a click or Enter on the header. Unknown values always go last. */
export function Table<Row>({ columns, rows, getKey, start, maxHeight, minWidth, rowClass, tight = false, label }: { columns: Column<Row>[]; rows: Row[]; getKey: (r: Row) => string; start?: { key: string; dir: 1 | -1 }; maxHeight?: number; minWidth?: number; rowClass?: (r: Row) => string; tight?: boolean; label: string }) {
  const [sort, setSort] = useState(start ?? null);
  const sorted = useMemo(() => {
    const value = sort && columns.find((c) => c.key === sort.key)?.sort;
    if (!sort || !value) return rows;
    return [...rows].sort((a, b) => {
      const x = value(a), y = value(b);
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [rows, sort, columns]);
  const pad = tight ? 'px-1 py-1' : 'px-3 py-2';
  return (
    <ScrollBox maxHeight={maxHeight} className="rounded-xl border border-black/[0.06]">
      <table className="w-full border-separate border-spacing-0 text-text" style={{ minWidth }} aria-label={label}>
        <thead className="sticky top-0 z-20">
          <tr>
            {columns.map((c, i) => {
              const on = sort?.key === c.key;
              return (
                <th key={c.key} scope="col" aria-sort={on ? (sort!.dir === 1 ? 'ascending' : 'descending') : undefined} style={{ width: c.width }} className={`${i === 0 ? 'px-3 sticky left-0 z-10' : tight ? 'px-1' : 'px-3'} bg-navy py-2.5 text-label font-semibold text-white ${ALIGN[c.align ?? 'left']}`}>
                  {c.sort ? (
                    <button type="button" onClick={() => setSort(on ? { key: c.key, dir: sort!.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 })} className="inline-flex items-center gap-1 rounded outline-white">
                      {c.header}{on ? (sort!.dir === 1 ? <ArrowUp size={13} /> : <ArrowDown size={13} />) : <ArrowUpDown size={13} className="opacity-60 print:hidden" />}
                    </button>
                  ) : c.header}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr key={getKey(r)} className={`${i % 2 ? 'bg-rowB' : 'bg-rowA'} ${rowClass?.(r) ?? ''}`}>
              {columns.map((c, k) => <td key={c.key} className={`${k === 0 ? 'bg-inherit px-3 py-1.5 sticky left-0 z-10' : c.plain ? 'p-0' : pad} align-middle ${ALIGN[c.align ?? 'left']}`}>{c.render(r, i)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollBox>
  );
}
