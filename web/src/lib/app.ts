import { createContext, useContext } from 'react';
import { MAIN_STORES } from '@shared/measure.mjs';
import type { Family, Health, Latest, Products, Shoe } from '../types';
import type { Calc } from './calc';
import { GROUP } from './brand';
import { footLockerPhoto } from '../components/ui/Photo';

export interface App {
  products: Products; latest: Latest | null; health: Health | null;
  start: string; date: string; day: number; days: string[];
  openShoe: (code: string) => void; openFamily: (id: string) => void; openCalc: (c: Calc) => void; go: (parts: string[]) => void;
}
export const AppContext = createContext<App | null>(null);
export const useApp = () => useContext(AppContext)!;

// Families without a photo from our own shoes take it from a colour seen on Foot Locker's list.
const EXTRA: Record<string, string> = { aj1mid: 'X8481406', aj1high: 'Q5495005' };
export const familyPhoto = (p: Products, id: string) => allShoes(p).find((s) => s.family === id && s.image)?.image ?? (EXTRA[id] ? footLockerPhoto(EXTRA[id]) : null);
export const familyOf = (p: Products, id: string): Family | undefined => p.families.find((f) => f.id === id);
/** Our 20 shoes and, at the end, the extra ones. Use this only to show shoes, never to count. */
export const allShoes = (p: Products): Shoe[] => [...p.shoes, ...(p.extra ?? [])];
export const shoesTitle = (p: Products) => `Our ${p.shoes.length} shoes${p.extra?.length ? ` + ${p.extra.length} extra` : ''}`;
export const shoeOf = (p: Products, code: string): Shoe | undefined => allShoes(p).find((s) => s.code === code);
/** Does this store sell the brand at all? Nike.com has no rivals. */
export const soldAt = (store: string, s: Shoe) => store !== 'nike' || s.brand === 'Nike' || s.brand === 'Jordan';
export const shoeName = (s: Shoe) => s.name;
export const mainStores = MAIN_STORES;
export const groupOf = (f?: { group: keyof typeof GROUP }) => GROUP[f?.group ?? 'Established'];
export const STATUS: Record<string, string> = { in_stock: 'In stock', sold_out: 'Sold out', not_listed: 'Not listed', blocked: 'Not read today', error: 'Not read today' };
export const growing = (day: number, what = 'line') => `Day ${day}: this ${what} grows daily`;
