import type { Families, History, Labels, Products, Rankings, Reading, ShelfEvent, Styles } from '../web/src/types';
export type Measure = 'sale' | 'discount' | 'sizes';
export type Scope = { group: string } | { family: string } | { shoe: string };
export interface Item { key: string; path: string[]; family: string; store: string; shoe: string | null; values: Map<string, number>; read: Set<string> }
export interface Part { family: string; store: string; shoe: string | null; value: number }
export interface Change { change: number; points: number; direction: 'up' | 'down' | 'steady'; label: string; before: number; after: number; earlier: [string, string]; later: [string, string]; used: string[] }
export interface FamilyRow { date: string; family: string; store: string; status: string; listed: number | null; available: number | null; onDiscount: number | null; averageDiscount: number | null; averageDiscountAllColours: number | null; partial: 0 | 1 }
export interface NumberInput { measure: Measure; scope: Scope; products: Products; families?: Families | null; history?: History | null; stores?: string[]; date: string; start: string }
export interface Band { id: string; label: string; from: number }
export const MAIN_STORES: string[];
export const GROUPS: ('Established' | 'Newer' | 'Rivals')[];
export const LEAST_COLOURS: number;
export const STEADY_POINTS: number;
export const FIRST_ARROW_DAY: number;
export const WEEKLY_ARROW_DAY: number;
export const BANDS: Band[];
export function daysBetween(from: string, to: string): number;
export function dayNumber(start: string, date: string): number;
export function mean(list: number[]): number | null;
export function familyRows(families?: Families | null): FamilyRow[];
export function groupFamilies(products: Products, group: string): string[];
export function storeShare(row: FamilyRow | undefined, measure?: Measure): { value: number | null; reason?: string };
export function sizeShare(pattern: string | null, status: string): number | null;
export function buildItems(input: Omit<NumberInput, 'date' | 'start'>): Item[];
export function nestedMean(items: Item[], valueOf: (i: Item) => number | null): number | null;
export function valueOn(items: Item[], date: string): number | null;
export function lineOf(items: Item[], dates: string[]): { points: { date: string; value: number | null }[]; used: string[] };
export function changeOf(items: Item[], start: string, today: string): Change | null;
export function numberFor(input: NumberInput): { value: number | null; items: Item[]; change: Change | null; parts: Part[] };
export function placeOn(rankings: Rankings | null | undefined, store: string, family: string, date: string): number | null | undefined;
export function bandOf(discount: number | null | undefined): Band | null;
export function shelfWords(r: { status: string; sizes?: string | null; discount?: number | null }): string;
export function headline(classics: number | null, newer: number | null): { parts: { text: string; number?: 'classics' | 'newer' }[]; same?: boolean };
export function trendWords(classics: Change | null, newer: Change | null, day: number): string;
export function allDays(start: string, date: string): string[];
export function shopsPerSize(reading: Reading | undefined, sizes: string[]): number | null;
export function sizeEventsPerDay(events: ShelfEvent[], days: string[]): { day: string; soldOut: number; back: number }[];
export interface NewColour { code: string; title: string; family: string; firstSeen: string; firstStore: string; justIn: number; atStart: number }
export function newColours(styles?: Styles | null): NewColour[];
export interface DicksRow { date: string; family: string; status: string; listed: number; available: number; onSale: number; saleUnknown: number; backOrderOnly: number; storeOnly: number; stockNotShown: number }
export function dicksShare(row?: DicksRow): { value: number | null; known?: number; reason?: string };
export function fullPriceChange(c: Change | null): Change | null;
export function priceAt(history: History | null | undefined, code: string, store: string, date: string): { date: string; price: number; discount: number | null } | null;
import type { Events, Latest, StoreOffer } from '../web/src/types';
export const WEEK_DAYS: number;
export const MONTH_DAYS: number;
export const LEAST_GOOD_DAYS: number;
export const PLACE_STEP: number;
export const LEAST_SHARE: number;
export interface Block { number: number; from: string; to: string; last: string; day: number; length: number; finished: boolean }
export interface WeekPart { key: string; path: string[]; family: string; store: string; shoe: string | null; days: number; value: number | null }
export interface WeekNumber { value: number | null; used: WeekPart[]; leftOut: WeekPart[]; change: Change | null }
export interface PlaceOver { days: number; daysOn: number; onPage: boolean | null; place: number | null; womens: boolean }
export interface PlaceChange { before: number | null; after: number | null; earlier: [string, string]; later: [string, string]; label: string; places: number | null; direction: 'up' | 'down' | 'steady'; entered?: boolean; left?: boolean; off?: boolean }
export interface BackChange { before: number; after: number; sizes: number; direction: 'up' | 'down' | 'steady'; label: string }
export interface WeekRow { family: string; sale: WeekNumber; discount: WeekNumber; sizes: WeekNumber | null; back: { value: number | null; change: BackChange | null } | null; place: (PlaceOver & { change: PlaceChange | null }) | null }
export interface ReportFiles { products: Products; families?: Families | null; history?: History | null; events?: Events | null; rankings?: Rankings | null; labels?: Labels | null }
export type Tone = 'good' | 'bad' | 'steady';
export interface Signs {
  sale: { tone: Tone | null; points: number | null; change: Change | null };
  rivals: { tone: Tone | null; points: number | null; group: Change | null; rivals: Change | null };
  page: { tone: Tone | null; up: string[]; down: string[]; moves: { family: string; change: PlaceChange | null; womens: boolean }[] };
  sizes: { change: Change | null };
  label: string | null;
}
export type Answer = 'early' | 'missing' | 'better' | 'worse' | 'mixed' | 'steady';
export const SIGN_NAMES: Record<'sale' | 'rivals' | 'page', string>;
export const ANSWERS: Record<Answer, string>;
export function startChange(items: Item[], start: string, today: string): Change | null;
export function weeksTo(start: string, date: string): Block[];
export function monthsTo(start: string, date: string): Block[];
export function dateOfDay(start: string, n: number): string;
export function weekNumber(input: Omit<NumberInput, 'date' | 'start'>, week: Block): WeekNumber;
export function isWomens(who?: string): boolean;
export function placeOver(rankings: Rankings | null | undefined, family: string, span: [string, string], need?: number, counted?: boolean): PlaceOver;
export function weekRow(files: ReportFiles, family: string, week: Block): WeekRow;
export function goodDays(families: Families | null | undefined, week: Block): { date: string; state: 'good' | 'missed' | 'later' }[];
export function signsFor(input: ReportFiles & { group: string; start: string; date: string }): Signs;
export function answerOf(signs: Signs, day: number): Answer;
export interface FamilySigns { family: string; sale: Change | null; page: PlaceChange | null; sizes: Change | null; tones: { sale: Tone | null; page: Tone | null }; result: 'early' | 'missing' | 'agree' | 'mixed'; womens: boolean }
export function familySigns(input: ReportFiles & { family: string; start: string; date: string }): FamilySigns;
export function readingShares(input: { products: Products; history?: History | null; days: string[]; stores?: string[] }): { store: string; expected: number; days: { date: string; good: number; share: number }[] }[];
export function shareTone(share: number): 'good' | 'part' | 'bad';
export function firstDay(products?: Products | null, latest?: Latest | null): string;
export interface Fact { id: string; kind: 'sale' | 'page' | 'rivals' | 'back' | 'sizes' | 'label'; code?: string; colour?: string; group?: 'Established' | 'Newer' | 'Rivals'; family?: string; value: number | null; weekly: boolean; change: (Partial<Change> & Partial<PlaceChange> & { direction: 'up' | 'down' | 'steady'; label: string }) | null; tone: Tone | 'none' }
export function reportFacts(input: ReportFiles & { start: string; date: string }): { week: Block; day: number; facts: Fact[] };
export type LabelKind = 'bought' | 'cart';
export interface LabelRow { date: string; code: string; store: string; status: string; bought: number | null; cart: number | null; doubtful: number }
export const LABEL_KINDS: Record<LabelKind, string>;
export const LABEL_STEP: number;
export const LABEL_WEEKS: number;
export const LEAST_COMPARED: number;
export function labelRows(labels?: Labels | null): LabelRow[];
export function labelOn(row: LabelRow | undefined, kind: LabelKind): { state: 'shown' | 'not_shown' | 'not_listed' | 'not_read'; count: number | null; doubtful: boolean };
export function labelCheck(input: ReportFiles & { start: string; date: string }): { week: number; finished: number; compared: number; ready: boolean; signs: Record<'discount' | 'place' | 'sizes', { together: number; of: number }> };
export type CodeStatus = 'yes' | 'no' | 'unknown';
export const CODE_WORDS: Record<CodeStatus, string>;
export function couponWords(r?: Reading): string;
export function codeStatus(r?: Reading): CodeStatus | null;
export function priceWithCode(r: Reading | undefined, offer?: StoreOffer): { price: number; code: string; percent: number } | null;
