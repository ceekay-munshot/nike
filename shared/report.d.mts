import type { Answer, Block, Fact, ReportFiles, Signs } from './measure.mjs';
export interface FactWords { name: string; value: string | null; move: string | null; when: string | null }
export interface SaidFact extends Fact { words: FactWords }
export type MonthGroup = 'Established' | 'Newer';
export const MONTH_GROUPS: MonthGroup[];
export function dayWords(date: string): string;
export function oneDecimal(n: number): string;
export function whenWords(label: string): string | null;
export function gapWords(points: number, tone: string): string;
export function pageWords(page: Signs['page']): string | null;
export interface ReportAt { day: number; date: string; week: Block; month: Block; facts: SaidFact[]; groups: Record<MonthGroup, { signs: Signs; answer: Answer; facts: { id: string; words: FactWords & { kind: string } }[]; line: string }>; linesFromAi: boolean; key: string; points: { fact: string; text: string }[] }
export function reportAt(input: ReportFiles & { start: string; date: string }): ReportAt;
export function pointLook(fact: Fact): { kind: Fact['kind']; tone: Fact['tone']; direction: 'up' | 'down' | 'steady' | null };
