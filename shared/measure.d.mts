import type { Families, History, Products, Rankings, Reading, ShelfEvent, Styles } from '../web/src/types';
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
