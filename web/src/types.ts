export type GroupId = 'Established' | 'Newer' | 'Rivals';
export interface Family { id: string; name: string; group: GroupId; brand: string; counts: string; familyLevelOnly?: boolean }
export interface Shoe { code: string; name: string; brand: string; family: string; group: GroupId; colour: string | null; originalPrice: number; image: string | null; listedByNike: string | null; note?: string; stores: Record<string, { firstListed: string | null; disappearedOn?: string }> }
export interface Products { updatedAt: string; sizes: string[]; stores: { id: string; name: string; origin: string }[]; groups: GroupId[]; families: Family[]; shoes: Shoe[] }
export interface Reading {
  status: string; readAt: string | null; url: string; stale: boolean; price?: number | null; discount?: number | null; sizes?: string; sizesIn?: string[]; sizesOut?: string[];
  stockLevels?: Record<string, string>; shopsHolding?: Record<string, number>; coupon?: string; reviews?: number; flags?: string[]; reason?: string; image?: string; otherSizesIn?: string[]; otherSizesPrice?: number;
  disappearedOn?: string; lastGood?: { date: string; status: string; price: number | null; discount: number | null; sizes: string | null; sizesIn?: string[] };
}
export interface Latest { updatedAt: string; date: string; readings: Record<string, Reading> }
export type HistoryRow = [string, string, number | null, number | null, string | null, string[]?];
export interface History { updatedAt: string; sizes: string[]; series: Record<string, HistoryRow[]> }
export interface ShelfEvent { id: string; date: string; at: string; type: 'price_change' | 'sold_out' | 'restock' | 'new' | 'disappeared'; scope?: string; store: string; code: string; family: string; name: string; sizes?: string[]; wholeShoe?: boolean; from?: number; to?: number; change?: number; since?: string; note?: string; price?: number | null; justIn?: boolean; check?: boolean; url?: string }
export interface Events { updatedAt: string; events: ShelfEvent[] }
export interface Families { updatedAt: string; columns: string[]; rows: (string | number | null)[][]; partialNotes: Record<string, string>; sources: Record<string, string>; newColours: unknown[] }
export interface Styles { columns: string[]; rows: [string, string, string, string, string, number, number][] }
export interface Place { position: number | null; code?: string; title?: string; who?: string; onDiscount?: boolean; note?: string }
export interface Rankings { label: string; note: string; stores: Record<string, { url: string | null; days: { date: string; status: string; readAt: string; outOf?: number; positions: Record<string, Place>; reason?: string }[] }> }
export interface StoreHealth { name: string; ok: boolean; lastGoodAt: string | null; expected: number; received: number; familiesExpected: number; familiesReceived: number; message: string }
export interface DicksHealth { name: string; ok: boolean; readToday: boolean; lastGoodAt: string | null; familiesExpected: number; familiesReceived: number; shoesConfirmed: number; message: string }
export interface Health { updatedAt: string; date: string; stores: Record<string, StoreHealth>; dicks?: DicksHealth; otherStores?: { testedAt?: string; stores?: { store: string; result: string; reason: string }[] } }
export interface DicksReading { confirmed: boolean; status: string; stale: boolean; readAt?: string; url?: string; colour?: string; price?: number | null; discount?: number | null; sizes?: string; matchedBy?: 'photo name' | 'style number'; backOrder?: string[]; storeOnly?: string[]; priceInCart?: boolean; lastGood?: { date: string; status: string; price: number | null; sizes: string } }
export interface Dicks { updatedAt: string; name: string; startedOn: string | null; date: string | null; note: string; columns: string[]; rows: (string | number | null)[][]; urls: Record<string, string>; reasons: Record<string, string>; readings: Record<string, DicksReading> }
export interface PastCopy { date: string; link?: string; url?: string; store?: string; list?: string; families?: Record<string, { price?: number | null; lowest?: number | null; from?: number | null; position?: number | null; count?: number }> }
export interface Past { label: string; status: string; message: string; copies: PastCopy[] }
export type By = 'ai' | 'rules';
export interface ReportText { key: string; by: By; model: string | null; writtenAt: string; points: { fact: string; text: string }[] }
export interface ReportFact { id: string; kind: 'sale' | 'page' | 'rivals' | 'back' | 'sizes'; tone: 'good' | 'bad' | 'steady' | 'none'; direction: 'up' | 'down' | 'steady' | null; group?: GroupId; family?: string; value: number | null; weekly: boolean; words: { name: string; value: string | null; move: string | null; when: string | null } }
export interface Report extends ReportText { updatedAt: string; date: string; day: number; lines: Record<string, string>; facts: ReportFact[]; copies: { weeks: number[]; months: number[] } }
export interface WeekCopy extends ReportText { kind: 'week'; number: number; from: string; to: string; savedAt: string; facts: ReportFact[] }
export interface MonthCopy { kind: 'month'; number: number; from: string; to: string; savedAt: string; key: string; by: By; model: string | null; writtenAt: string; answers: Record<string, { answer: string; line: string }> }
export interface Files { report: Report; products: Products; latest: Latest; history: History; events: Events; families: Families; styles: Styles; rankings: Rankings; health: Health; dicks: Dicks; past: Past }
