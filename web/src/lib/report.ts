import { useMemo } from 'react';
import { goodDays, monthsTo, weeksTo, LEAST_GOOD_DAYS, type Block } from '@shared/measure.mjs';
import { reportAt, type MonthGroup, type ReportAt } from '@shared/report.mjs';
import type { By, MonthCopy, ReportFact, WeekCopy } from '../types';
import { useApp } from './app';
import { useCopy, useFiles } from './data';
import { shortDate } from './format';
import { useChoice } from './state';

export const span = (from: string, to: string) => `${shortDate(from)} to ${shortDate(to)}`;
export const blockName = (b: Block, what = 'Week') => `${what} ${b.number}${b.finished ? '' : ' so far'}`;

/** The data files the Report tab works with, all in one place. */
export function useReportFiles() {
  const { products, start, date, day, latest } = useApp();
  const { data, loading } = useFiles('families', 'history', 'rankings', 'events', 'labels', 'report');
  const { families, history, rankings, events, labels, report } = data;
  const files = useMemo(() => ({ products, families, history, rankings, events, labels, start }), [products, families, history, rankings, events, labels, start]);
  return { files, report, loading, products, start, date, day, latest };
}

/** The chosen week. It opens on the newest week that has enough good days. A choice is kept only until there is newer data. */
export function useWeek() {
  const { files, start, date } = useReportFiles();
  const weeks = useMemo(() => weeksTo(start, date).reverse(), [start, date]);
  const enough = (w: Block) => goodDays(files.families, w).filter((d) => d.state === 'good').length >= LEAST_GOOD_DAYS;
  const first = weeks.find(enough) ?? weeks[0];
  const key = (w: Block) => `${w.number}@${date}`;
  const [value, set] = useChoice('report-week', weeks.map(key), key(first));
  return { weeks, week: weeks.find((w) => key(w) === value) ?? first, set: (w: Block) => set(key(w)), key, enough };
}
export function useMonth() {
  const { start, date } = useReportFiles();
  const months = useMemo(() => monthsTo(start, date).reverse(), [start, date]);
  const key = (m: Block) => `${m.number}@${date}`;
  const [value, set] = useChoice('report-month', months.map(key));
  return { months, month: months.find((m) => key(m) === value) ?? months[0], set: (m: Block) => set(key(m)), key };
}

const live = new WeakMap<object, Map<string, ReportAt>>();
/** The facts of one day, worked out once per day and data set. */
function useReportAt(date: string) {
  const { files } = useReportFiles();
  return useMemo(() => {
    const known = live.get(files) ?? live.set(files, new Map()).get(files)!;
    if (!known.has(date)) known.set(date, reportAt({ ...files, date }));
    return known.get(date)!;
  }, [files, date]);
}

/**
 * The points of a week. The saved text is used only when it was written for exactly the numbers on this page.
 * Otherwise the page makes the fixed sentences itself. A finished week keeps the text that was saved for it.
 */
export function useWeekText(week: Block): { points: { fact: string; text: string }[]; facts: ReportFact[]; by: By; at: ReportAt; loading: boolean } {
  const { report, date } = useReportFiles();
  const isNow = week.last === date;
  const at = useReportAt(isNow ? date : week.to);
  const { copy, loading } = useCopy<WeekCopy>(!isNow && report?.copies.weeks.includes(week.number) ? `reports/week-${String(week.number).padStart(2, '0')}` : null);
  const own: ReportFact[] = at.facts.map((f) => ({ id: f.id, kind: f.kind, tone: f.tone, direction: f.change?.direction ?? null, group: f.group, family: f.family, value: f.value, weekly: f.weekly, words: f.words }));
  const saved = copy ?? (isNow && report?.key === at.key ? report : null);
  return saved ? { points: saved.points, facts: saved.facts, by: saved.by, at, loading } : { points: at.points, facts: own, by: 'rules', at, loading };
}
/** The two month answers and the line under each. The answers always come from the rules. */
export function useMonthText(month: Block): { at: ReportAt; lines: Record<MonthGroup, string>; by: By } {
  const { report, date } = useReportFiles();
  const isNow = month.last === date;
  const at = useReportAt(isNow ? date : month.to);
  const { copy } = useCopy<MonthCopy>(!isNow && report?.copies.months.includes(month.number) ? `reports/month-${month.number}` : null);
  const own = { Established: at.groups.Established.line, Newer: at.groups.Newer.line };
  if (copy) return { at, lines: { Established: copy.answers.Established.line, Newer: copy.answers.Newer.line }, by: copy.by };
  if (isNow && report?.key === at.key) return { at, lines: { ...own, ...report.lines }, by: at.linesFromAi ? report.by : 'rules' };
  return { at, lines: own, by: 'rules' };
}
