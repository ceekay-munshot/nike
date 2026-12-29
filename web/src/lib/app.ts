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

// Air Jordan 1 Mid and High have no fixed shoe of ours, so their photo comes from a colour seen on Foot Locker's list.
const EXTRA: Record<string, string> = { aj1mid: 'X8481406', aj1high: 'Q5495005' };
export const familyPhoto = (p: Products, id: string) => p.shoes.find((s) => s.family === id && s.image)?.image ?? (EXTRA[id] ? footLockerPhoto(EXTRA[id]) : null);
export const familyOf = (p: Products, id: string): Family | undefined => p.families.find((f) => f.id === id);
export const shoeOf = (p: Products, code: string): Shoe | undefined => p.shoes.find((s) => s.code === code);
export const shoeName = (s: Shoe) => s.name;
export const mainStores = MAIN_STORES;
export const groupOf = (f?: { group: keyof typeof GROUP }) => GROUP[f?.group ?? 'Established'];
export const STATUS: Record<string, string> = { in_stock: 'In stock', sold_out: 'Sold out', not_listed: 'Not listed', blocked: 'Not read today', error: 'Not read today' };
export const growing = (day: number, what = 'line') => `Day ${day}: this ${what} grows daily`;
