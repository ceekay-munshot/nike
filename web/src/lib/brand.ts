import type { GroupId } from '../types';

// "dark" is used wherever white text sits on the colour (hover titles, active pills).
export const GROUP: Record<GroupId, { name: string; short: string; color: string; dark: string; soft: string }> = {
  Established: { name: 'Nike classics', short: 'Classics', color: '#257de0', dark: '#1b5fb5', soft: '#c9dff8' },
  Newer: { name: 'Nike newer', short: 'Newer', color: '#f47230', dark: '#b84a10', soft: '#fcd9c4' },
  Rivals: { name: 'Rivals', short: 'Rivals', color: '#00b894', dark: '#007a62', soft: '#b9ebe0' },
};
// Only for charts that compare stores. Never on one chart with the group colours.
export const STORE: Record<string, { name: string; color: string; dark: string }> = {
  nike: { name: 'Nike.com', color: '#257de0', dark: '#1b5fb5' },
  footlocker: { name: 'Foot Locker', color: '#f47230', dark: '#b84a10' },
  champs: { name: 'Champs Sports', color: '#00b894', dark: '#007a62' },
  shoepalace: { name: 'Shoe Palace', color: '#f2a600', dark: '#8a5c00' },
  dtlr: { name: 'DTLR', color: '#ee7fac', dark: '#a8346a' },
  dicks: { name: "Dick's", color: '#75829a', dark: '#4a566b' }, // neutral on purpose: a coloured bar here could look like good or bad news
};
export const BAND: Record<string, { bg: string; ink: string }> = {
  full: { bg: '#e8f7ee', ink: '#14213d' }, d10: { bg: '#fff0c2', ink: '#14213d' }, d20: { bg: '#ffd36b', ink: '#14213d' },
  d30: { bg: '#ffa24a', ink: '#14213d' }, d40: { bg: '#f26b3a', ink: '#14213d' }, d50: { bg: '#c9302c', ink: '#ffffff' },
};
export const SIZE_IN = '#0aac23';
export const SIZE_OUT = '#dc3c3d';
export const NEUTRAL = '#3a465c';
export const NAVY = '#0b2a5b';
