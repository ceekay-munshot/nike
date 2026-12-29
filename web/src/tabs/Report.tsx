import { useState } from 'react';
import { CalendarDays, CalendarRange, FileDown, ShieldCheck } from 'lucide-react';
import type { Block } from '@shared/measure.mjs';
import { useApp } from '../lib/app';
import { useFiles } from '../lib/data';
import { longDate } from '../lib/format';
import { blockName, span, useMonth, useReportFiles, useWeek } from '../lib/report';
import { useSub } from '../lib/state';
import { OutsideChecks } from '../components/report/Checks';
import { MonthView } from '../components/report/Month';
import { PrintPages } from '../components/report/Print';
import { TrustView } from '../components/report/Trust';
import { WeekView } from '../components/report/Week';
import { Loading } from '../components/ui/Card';
import { Dropdown, FilterRow } from '../components/ui/Controls';
import { SubTabs } from '../components/ui/Tabs';

const VIEWS = [{ key: 'this-week', label: 'This week', icon: CalendarDays }, { key: 'this-month', label: 'This month', icon: CalendarRange }, { key: 'can-we-trust-it', label: 'Can we trust it?', icon: ShieldCheck }] as const;

export default function Report({ route }: { route: string[] }) {
  const { go } = useApp();
  const [sub, setSub] = useSub('report', route, VIEWS.map((v) => v.key), go);
  const { loading, files, date } = useReportFiles();
  useFiles('google', 'nike-results'); // ready before "Save as PDF" needs them
  const weeks = useWeek(), months = useMonth();
  const [saving, setSaving] = useState(false);
  if (loading && !files.families) return <Loading />;
  const pick = (label: string, list: Block[], now: Block, key: (b: Block) => string, set: (b: Block) => void, what: string) => <Dropdown label={label} width={230} value={key(now)} onChange={(v) => { const b = list.find((x) => key(x) === v); if (b) set(b); }} options={list.map((b) => ({ value: key(b), label: blockName(b, what), hint: span(b.from, b.to) }))} />;
  const monthPick = months.months.length > 1 ? pick('Month', months.months, months.month, months.key, months.set, 'Month') : null;
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-4">
        <SubTabs active={sub} onChange={setSub} tabs={[...VIEWS]} />
        <button type="button" disabled={saving} onClick={() => setSaving(true)} className="mb-4 inline-flex items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-text font-semibold text-brand transition hover:border-brand/40 disabled:opacity-60"><FileDown size={16} strokeWidth={2.3} />{saving ? 'Making the pages' : 'Save as PDF'}</button>
      </div>
      {sub === 'this-week' && <FilterRow>{pick('Week', weeks.weeks, weeks.week, weeks.key, weeks.set, 'Week')}</FilterRow>}
      {sub === 'this-month' && monthPick && <FilterRow>{monthPick}</FilterRow>}
      {sub === 'this-week' ? <WeekView key={weeks.week.number} week={weeks.week} /> : sub === 'this-month' ? <MonthView key={months.month.number} month={months.month} /> : <TrustView month={months.month} filter={monthPick} />}
      {saving && <PrintPages title={`Shelf report ${date}`} onDone={() => setSaving(false)} pages={[
        { key: 'week', name: `${blockName(weeks.week)}, ${span(weeks.week.from, weeks.week.last)}`, view: <WeekView week={weeks.week} print /> },
        { key: 'month', name: `${blockName(months.month, 'Month')}, ${span(months.month.from, months.month.last)}`, view: <MonthView month={months.month} print /> },
        { key: 'trust', name: `Can we trust it? Read on ${longDate(date)}`, view: <TrustView month={months.month} print /> },
        { key: 'checks', name: `Three checks from outside. Read on ${longDate(date)}`, view: <OutsideChecks /> },
      ]} />}
    </>
  );
}
