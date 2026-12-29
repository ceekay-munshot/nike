// Whole-family tracking: which colours belong to which family, and where each store lists them.
// "match" is tested against the store's own product title. "not" removes look-alikes.

const NOT_LIFESTYLE = /golf|cleat|\bMCS\b|\bTD\b|low g\b|by you|unlocked by/i;
const JORDAN_1 = String.raw`(air jordan 1|jordan aj ?1|jordan 1|jordan retro 1)\b(?!\d)`;

export const FAMILIES = [
  { id: 'af1', name: 'Air Force 1', group: 'Established', brand: 'Nike', counts: "All men's Air Force 1 versions (low, mid, high, '07, LV8, special editions).", match: /air force 1\b/i, not: NOT_LIFESTYLE },
  { id: 'dunk', name: 'Dunk Low', group: 'Established', brand: 'Nike', counts: "All men's Dunk Low versions, including SB and GORE-TEX.", match: /dunk low/i, not: NOT_LIFESTYLE },
  { id: 'aj1low', name: 'Air Jordan 1 Low', group: 'Established', brand: 'Nike', counts: "All men's Air Jordan 1 Low versions, including Low OG and Low SE. No golf shoes or cleats.", match: new RegExp(`${JORDAN_1}.*\\blow\\b`, 'i'), not: NOT_LIFESTYLE },
  { id: 'aj1mid', name: 'Air Jordan 1 Mid', group: 'Established', brand: 'Nike', familyLevelOnly: true, counts: "All men's Air Jordan 1 Mid versions. Family level only: no fixed shoes.", match: new RegExp(`${JORDAN_1}.*\\bmid\\b`, 'i'), not: NOT_LIFESTYLE },
  { id: 'aj1high', name: 'Air Jordan 1 High', group: 'Established', brand: 'Nike', familyLevelOnly: true, counts: "All men's Air Jordan 1 High versions. Family level only: no fixed shoes.", match: new RegExp(`${JORDAN_1}.*\\b(high|hi)\\b`, 'i'), not: NOT_LIFESTYLE },
  { id: 'p6000', name: 'P-6000', group: 'Newer', brand: 'Nike', counts: "All men's P-6000 colours.", match: /\bp[- ]?6000\b/i, not: NOT_LIFESTYLE },
  { id: 'v5rnr', name: 'V5 RNR', group: 'Newer', brand: 'Nike', counts: "All men's V5 RNR colours.", match: /\bv5 rnr\b/i, not: NOT_LIFESTYLE },
  { id: 'samba', name: 'adidas Samba', group: 'Rivals', brand: 'adidas', counts: "All men's Samba versions. No Sambae or Samba Jane.", match: /\bsamba\b/i, not: /samba jane|ballet/i },
  { id: 'gazelle', name: 'adidas Gazelle Indoor', group: 'Rivals', brand: 'adidas', counts: "Men's Gazelle Indoor colours only.", match: /gazelle indoor/i, not: /golf/i },
  { id: 'nb530', name: 'New Balance 530', group: 'Rivals', brand: 'New Balance', counts: "Men's and unisex 530 colours. At Foot Locker and Champs these are listed as women's, so we go by the style code (M or U).", match: /\b530\b/, not: /golf/i },
  { id: 'nb1906r', name: 'New Balance 1906R', group: 'Rivals', brand: 'New Balance', counts: "Men's and unisex 1906 and 1906R colours. No 1906L loafers.", match: /\b1906R?\b/i, not: /golf|1906L/i },
];

export const familyOf = (title) => FAMILIES.find((f) => f.match.test(title) && !f.not?.test(title)) || null;

// Where each store lists its families. A family that is missing here is not tracked at that store.
export const FAMILY_SOURCES = {
  nike: {
    walls: [
      { path: '/w/mens-air-force-1-shoes-5sj3yznik1zy7ok', families: ['af1'] },
      { path: '/w/mens-dunk-shoes-90aohznik1zy7ok', families: ['dunk'] },
      { path: '/w/mens-jordan-1-shoes-4fokyznik1zy7ok', families: ['aj1low', 'aj1mid', 'aj1high'] },
    ],
    groups: [
      { groupKey: 'nX3hJMZg', path: '/t/p-6000-shoes-nX3hJMZg', family: 'p6000' },
      { groupKey: 'WHxi2GRN', path: '/t/v5-rnr-mens-shoes-WHxi2GRN', family: 'v5rnr' },
    ],
  },
  // An empty list means the store has no page for that family; colours then come from our own shoes' pages.
  footlocker: {
    af1: ['mens/shoes/nike/air-force-1'], dunk: ['mens/shoes/nike/dunk'], aj1low: ['mens/shoes/jordan/aj-1'], aj1mid: ['mens/shoes/jordan/aj-1'], aj1high: ['mens/shoes/jordan/aj-1', 'collection/jordan/retro-1'],
    p6000: [], v5rnr: [], samba: ['shoes/adidas/samba'], gazelle: ['shoes/adidas-originals/gazelle'], nb530: ['shoes/new-balance/530'], nb1906r: ['shoes/new-balance/1906'],
  },
  champs: {
    af1: ['mens/shoes/nike/air-force-1'], dunk: ['collection/nike/dunk'], aj1low: ['collection/jordan/air-jordan-low'], aj1mid: ['collection/jordan/air-jordan-mid'], aj1high: ['collection/jordan/retro-1'],
    p6000: ['brands/nike/p-6000'], v5rnr: [], samba: ['brands/adidas/samba'], gazelle: ['brands/adidas/gazelle'], nb530: ['brands/new-balance/nb-530'], nb1906r: ['brands/new-balance/nb-1906'],
  },
  shoepalace: {
    af1: ['nike-air-force-1'], dunk: ['nike-dunk-low'], aj1low: ['jordan-1', 'air-jordan-1-low'], aj1mid: ['jordan-1', 'air-jordan-1-mid'], aj1high: ['jordan-1'],
    p6000: ['nike-p-6000'], v5rnr: ['nike-v5-rnr'], samba: ['adidas-samba'], gazelle: ['adidas-gazelle'], nb530: ['new-balance-530'], nb1906r: ['new-balance-1906r'],
  },
  dtlr: {
    af1: ['nike-air-force-1'], dunk: ['nike-dunk'], aj1low: ['air-jordan-low', 'jordan-retro-1'], aj1mid: ['jordan-mens-footwear'], aj1high: ['jordan-retro-1'],
    p6000: ['nike-p-6000'], v5rnr: ['nike-mens-footwear'], samba: ['adidas-samba'], gazelle: ['adidas-mens-footwear'], nb530: ['new-balance-530'], nb1906r: ['new-balance-1906r'],
  },
};
