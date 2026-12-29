import { useMemo } from 'react';
import { BarChart3, CalendarClock, Flag, HelpCircle, MinusCircle, Percent, Ruler, Shuffle, Swords, TrendingDown, TrendingUp, Trophy, type LucideIcon } from 'lucide-react';
import { ANSWERS, FIRST_ARROW_DAY, GROUPS, LEAST_GOOD_DAYS, MONTH_DAYS, SIGN_NAMES, WEEKLY_ARROW_DAY, dateOfDay, goodDays, weekNumber, weeksTo, type Answer, type Block, type Signs } from '@shared/measure.mjs';
import { MONTH_GROUPS, gapWords, whenWords, type MonthGroup } from '@shared/report.mjs';
import type { GroupId } from '../../types';
import { GROUP } from '../../lib/brand';
import { familyOf, familyPhoto, useApp } from '../../lib/app';
import { longDate, pct, plural, shortDate } from '../../lib/format';
import { span, useMonthText, useReportFiles } from '../../lib/report';
import { calcSigns, calcWeek } from '../../lib/reportCalc';
import { CalcButton } from '../CalcSheet';
import { groupLegend } from '../Filters';
import { Legend } from '../charts/ChartBase';
import { Columns } from '../charts/Columns';
import { Marks } from '../charts/Hover';
import { Photo } from '../ui/Photo';
import { Badge, Card, CardHeader, Empty } from '../ui/Card';
import { Mark, TONES, WrittenBy, type ToneName } from './bits';

const LOOK: Record<Answer, { icon: LucideIcon; bg: string; ink: string; soft: string }> = {
  better: { ...TONES.good, icon: TrendingUp }, worse: { ...TONES.bad, icon: TrendingDown }, steady: { ...TONES.steady, icon: MinusCircle },
  mixed: { icon: Shuffle, bg: '#a86a00', ink: '#6b4a00', soft: '#fff0c2' }, early: { ...TONES.none, icon: CalendarClock }, missing: { ...TONES.steady, icon: HelpCircle },
};
const QUESTION: Record<MonthGroup, string> = { Established: 'Are Nike classics steady?', Newer: 'Are newer shoes gaining?' };
const SIGN_ICON = { sale: Percent, rivals: Swords, page: Trophy };

function signWords(key: 'sale' | 'rivals' | 'page', s: Signs): string {
  if (key === 'sale') return s.sale.points === null ? 'No comparison' : s.sale.tone === 'steady' ? 'About the same on sale' : `${plural(Math.round(Math.abs(s.sale.points)), 'point')} ${s.sale.points < 0 ? 'fewer' : 'more'} on sale`;
  if (key === 'rivals') { const w = s.rivals.points === null ? null : gapWords(s.rivals.points, s.rivals.tone ?? ''); return w ? w[0].toUpperCase() + w.slice(1) : 'No comparison'; }
  if (!s.page.tone) return 'No comparison';
  const up = s.page.up.length, down = s.page.down.length, all = s.page.moves.filter((m) => m.change).length;
  return up && down ? `${up} up, ${down} down` : up || down ? `${up || down} of ${all} moved ${up ? 'up' : 'down'}` : 'No family moved';
}

export function MonthView({ month, print = false }: { month: Block; print?: boolean }) {
  const { files, products, start, date, latest } = useReportFiles();
  const { openCalc } = useApp();
  const { at, lines, by } = useMonthText(month);
  const weeks = useMemo(() => weeksTo(start, month.last === date ? date : month.to), [start, date, month]);
  const columns = useMemo(() => weeks.map((w) => ({ w, bars: GROUPS.map((g) => ({ g: g as GroupId, n: weekNumber({ ...files, measure: 'sale', scope: { group: g } }, w) })) })), [weeks, files]);
  const any = columns.some((c) => c.bars.some((b) => b.n.value !== null));
  const now = weeks[weeks.length - 1]; const good = goodDays(files.families, now).filter((d) => d.state === 'good').length;
  const soFar = at.day < WEEKLY_ARROW_DAY;
  return (
    <div className="space-y-4">
      {!month.finished && <MonthBar month={month} start={start} />}
      <div className={`grid gap-4 ${print ? 'grid-cols-2' : 'lg:grid-cols-2'}`}>
        {MONTH_GROUPS.map((group) => {
          const { signs, answer } = at.groups[group]; const look = LOOK[answer]; const Icon = look.icon; const g = GROUP[group];
          const shoes = products.families.filter((f) => f.group === group && !f.familyLevelOnly);
          return (
            <Card key={group} className="relative overflow-hidden">
              <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: g.color }} />
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-title font-bold text-ink">{QUESTION[group]}</h3>
                <div className="flex shrink-0 items-center gap-2"><span className="hidden gap-1.5 sm:flex">{shoes.map((f) => <Photo key={f.id} src={familyPhoto(products, f.id)} name={f.name} size={32} />)}</span><CalcButton what={QUESTION[group]} onClick={() => openCalc(calcSigns(group, at, files))} /></div>
              </div>
              <div className="mt-3 flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: look.soft }}>
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-white" style={{ background: look.bg }}><Icon size={26} strokeWidth={2.4} /></span>
                <div><div className="text-banner font-bold" style={{ color: look.ink }}>{ANSWERS[answer]}</div>{answer === 'early' && <div className="text-label" style={{ color: look.ink }}>First answer on {shortDate(dateOfDay(start, WEEKLY_ARROW_DAY))}</div>}</div>
              </div>
              <Marks label={`${g.name}: three signs`} className="mt-3 grid grid-cols-3 gap-2">
                {(['sale', 'rivals', 'page'] as const).map((key) => {
                  const tone = (signs[key].tone ?? 'none') as ToneName; const t = TONES[tone]; const K = SIGN_ICON[key]; const T = t.icon; const waiting = at.day < FIRST_ARROW_DAY;
                  const rows = key === 'sale' && signs.sale.change ? [{ label: 'Before', value: pct(signs.sale.change.before) }, { label: 'After', value: pct(signs.sale.change.after) }]
                    : key === 'rivals' && signs.rivals.group && signs.rivals.rivals ? [{ label: g.name, value: `${Math.round(signs.rivals.group.points)} points`, color: g.color }, { label: 'Rivals', value: `${Math.round(signs.rivals.rivals.points)} points`, color: GROUP.Rivals.color }]
                    : key === 'page' ? signs.page.moves.map((m) => ({ label: familyOf(products, m.family)!.name, value: !m.change ? (m.womens ? "women's, not counted" : 'no comparison') : m.change.direction === 'steady' ? 'no move' : `moved ${m.change.direction}` })) : undefined;
                  return (
                    <Mark key={key} open={() => openCalc(calcSigns(group, at, files))} className="flex flex-col gap-1 !rounded-xl p-2.5" tip={{ title: `${g.name}: ${SIGN_NAMES[key].toLowerCase()}`, color: g.dark, value: waiting ? `From ${shortDate(dateOfDay(start, FIRST_ARROW_DAY))}` : signWords(key, signs), date: signs.label ? `${signs.label[0].toUpperCase()}${signs.label.slice(1)}, up to ${longDate(at.date)}` : undefined, rows: waiting ? undefined : rows, meaning: { sale: 'Fewer colours on sale is a good sign.', rivals: 'January sales end for everyone, so we also compare with the rivals.', page: 'A place on a page, not a count of sales.' }[key] }}>
                      <span className="flex items-center gap-1.5 text-label font-semibold text-slate"><K size={15} className="shrink-0" />{SIGN_NAMES[key]}</span>
                      <span className="inline-flex items-center gap-1 self-start rounded-full px-2 py-0.5 text-label font-semibold" style={{ background: t.soft, color: t.ink }}><T size={13} strokeWidth={2.6} />{waiting ? `From ${shortDate(dateOfDay(start, FIRST_ARROW_DAY))}` : t.word || 'Not known'}</span>
                      {!waiting && <span className="text-label text-ink">{signWords(key, signs)}</span>}
                    </Mark>
                  );
                })}
              </Marks>
              <p className="mt-3 text-text font-medium text-ink">{lines[group]}</p>
              {signs.sizes.change && <p className="mt-1 flex items-start gap-1.5 text-label text-grey"><Ruler size={14} className="mt-px shrink-0" /><span>Sizes in stock: {pct(signs.sizes.change.before)} to {pct(signs.sizes.change.after)}. Shown, not a sign.{signs.label ? ` Compared: ${soFar ? 'so far, ' : ''}${whenWords(signs.label)}.` : ''}</span></p>}
              <div className="mt-auto"><WrittenBy by={by} /></div>
            </Card>
          );
        })}
      </div>
      <Card>
        <CardHeader icon={BarChart3} title="Is less on sale each week?" line="Share of colours on sale, average per week" right={any ? <Legend items={groupLegend()} /> : <Badge tone="blue">From {shortDate(dateOfDay(start, Math.max(LEAST_GOOD_DAYS, at.day + LEAST_GOOD_DAYS - good)))}</Badge>} />
        {any ? <Columns label="Share on sale per week" height={print ? 220 : 270} format={(n) => pct(n)} empty={weeks.length > 6 ? 'No data' : 'Not enough days'} groups={columns.map(({ w, bars }) => ({ label: [`Week ${w.number}`, w.finished ? span(w.from, w.to) : 'so far'], bars: bars.map(({ g, n }) => ({ id: g, value: n.value, color: GROUP[g].color, text: pct(n.value), open: () => openCalc(calcWeek('sale', { group: g }, files, w, latest)), tip: { title: GROUP[g].name, color: GROUP[g].dark, store: 'Average of our main stores', value: n.value === null ? 'Not enough days yet' : `${pct(n.value)} on sale`, date: `Week ${w.number}${w.finished ? '' : ' so far'}, ${span(w.from, w.last)}`, meaning: n.value === null ? `A week needs at least ${LEAST_GOOD_DAYS} good days.` : `${Math.round(n.value * 100)} of every 100 colours were below the original price.` } })) }))} />
          : <Empty icon={BarChart3}>{`The first columns come after ${LEAST_GOOD_DAYS} good days.`}</Empty>}
      </Card>
    </div>
  );
}

/** "Day 10 of 28", with the days on which something new appears. */
function MonthBar({ month, start }: { month: Block; start: string }) {
  const stops = month.number === 1 ? [{ day: FIRST_ARROW_DAY, label: 'First signs' }, { day: WEEKLY_ARROW_DAY, label: 'First answer' }, { day: MONTH_DAYS, label: 'Month done' }] : [];
  const share = (d: number) => (d / month.length) * 100;
  return (
    <Card className="!py-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-5">
        <span className="flex shrink-0 items-center gap-2 text-title font-bold text-ink"><Flag size={18} className="text-brand" />Day {month.day} of {month.length}{month.number > 1 ? `, month ${month.number}` : ''}</span>
        <Marks label="Days of this month" className={`relative min-w-0 flex-1 ${stops.length ? 'pb-9' : ''}`}>
          <div className="h-3 overflow-hidden rounded-full bg-[#dde4ef]" role="img" aria-label={`Day ${month.day} of ${month.length}`}><span className="block h-full rounded-full bg-gradient-to-r from-[#1b5fb5] to-[#4b2bbf]" style={{ width: `${share(month.day)}%` }} /></div>
          {stops.map((s) => { const done = month.day >= s.day; const when = shortDate(dateOfDay(start, s.day)); return (
            <Mark key={s.day} style={s.day === MONTH_DAYS ? undefined : { left: `${share(s.day)}%` }} className={`absolute top-0 flex -translate-x-1/2 flex-col items-center ${s.day === MONTH_DAYS ? '!translate-x-0 !items-end right-0' : ''}`} tip={{ title: s.label, color: '#1b5fb5', value: done ? 'Reached' : `Day ${s.day}`, date: longDate(dateOfDay(start, s.day)) }}>
              <span className={`h-3 w-1 ${done ? 'bg-white/90' : 'bg-[#8b97ab]'}`} />
              <span className={`mt-1 text-center text-label leading-4 ${s.day === MONTH_DAYS ? 'text-right' : ''} ${done ? 'font-semibold text-brand' : 'text-grey'}`}>{s.label}<span className="tnum block">{when}</span></span>
            </Mark>); })}
        </Marks>
      </div>
    </Card>
  );
}
