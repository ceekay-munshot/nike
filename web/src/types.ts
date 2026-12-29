export type GroupId = 'Established' | 'Newer' | 'Rivals';
export interface Family { id: string; name: string; group: GroupId; brand: string; counts: string; familyLevelOnly?: boolean }
export interface Shoe { code: string; name: string; brand: string; family: string; group: GroupId; colour: string | null; originalPrice: number; image: string | null; listedByNike: string | null; note?: string; extra?: boolean; stores: Record<string, { firstListed: string | null; disappearedOn?: string }> }
export interface Products { updatedAt: string; sizes: string[]; stores: { id: string; name: string; origin: string }[]; groups: GroupId[]; families: Family[]; shoes: Shoe[]; extra?: Shoe[] }
export interface Reading {
  status: string; readAt: string | null; url: string; stale: boolean; price?: number | null; discount?: number | null; sizes?: string; sizesIn?: string[]; sizesOut?: string[];
  stockLevels?: Record<string, string>; shopsHolding?: Record<string, number>; coupon?: { offers: string[]; codes: string[] }; noCouponsAllowed?: boolean; storeReleaseDate?: string; storeListPrice?: number; reviews?: number; flags?: string[]; reason?: string; image?: string; otherSizesIn?: string[]; otherSizesPrice?: number;
  disappearedOn?: string; lastGood?: { date: string; status: string; price: number | null; discount: number | null; sizes: string | null; sizesIn?: string[] };
}
export interface Latest { updatedAt: string; date: string; readings: Record<string, Reading> }
export type HistoryRow = [string, string, number | null, number | null, string | null, string[]?];
export interface History { updatedAt: string; sizes: string[]; series: Record<string, HistoryRow[]> }
export interface ShelfEvent { id: string; date: string; at: string; type: 'price_change' | 'sold_out' | 'restock' | 'new' | 'disappeared'; scope?: string; store: string; code: string; family: string; name: string; sizes?: string[]; wholeShoe?: boolean; from?: number; to?: number; change?: number; since?: string; note?: string; price?: number | null; justIn?: boolean; check?: boolean; url?: string; extra?: boolean }
export interface Events { updatedAt: string; events: ShelfEvent[] }
export interface Families { updatedAt: string; columns: string[]; rows: (string | number | null)[][]; partialNotes: Record<string, string>; sources: Record<string, string>; newColours: unknown[] }
export interface Styles { columns: string[]; rows: [string, string, string, string, string, number, number][] }
export interface Place { position: number | null; code?: string; title?: string; who?: string; onDiscount?: boolean; note?: string }
export interface Rankings { label: string; note: string; stores: Record<string, { url: string | null; days: { date: string; status: string; readAt: string; outOf?: number; positions: Record<string, Place>; reason?: string }[] }> }
export interface StoreHealth { name: string; ok: boolean; lastGoodAt: string | null; expected: number; received: number; familiesExpected: number; familiesReceived: number; extraExpected?: number; extraReceived?: number; message: string }
export interface OutsideHealth { name: string; ok: boolean | null; badDays: number; alarm: boolean; lastGoodAt: string | null; message: string; connected?: boolean }
export interface DicksHealth { name: string; ok: boolean; readToday: boolean; lastGoodAt: string | null; familiesExpected: number; familiesReceived: number; shoesConfirmed: number; message: string }
export interface RunInfo { startedAt: string; finishedAt: string; mode: string; trigger: string }
export interface Health { updatedAt: string; date: string; lastRun?: RunInfo | null; fullReading?: RunInfo | null; stores: Record<string, StoreHealth>; dicks?: DicksHealth; outside?: Record<string, OutsideHealth>; otherStores?: { testedAt?: string; stores?: { store: string; result: string; reason: string }[] } }
export interface DicksReading { confirmed: boolean; status: string; stale: boolean; readAt?: string; url?: string; colour?: string; price?: number | null; discount?: number | null; sizes?: string; matchedBy?: 'photo name' | 'style number'; backOrder?: string[]; storeOnly?: string[]; priceInCart?: boolean; lastGood?: { date: string; status: string; price: number | null; sizes: string } }
export interface Dicks { updatedAt: string; name: string; startedOn: string | null; date: string | null; note: string; columns: string[]; rows: (string | number | null)[][]; urls: Record<string, string>; reasons: Record<string, string>; readings: Record<string, DicksReading>; topSellers?: TopSellers | null }
export interface TopSellers { date: string; status: string; url: string; readAt?: string; reason?: string; sortedBy?: string | null; shown?: number; total?: number | null; families: string[]; shoes: string[]; positions: Record<string, number>; days: { date: string; status: string; families: string[] }[] }
export interface LabelInfo { status: string; readAt: string | null; url: string; reason?: string; bought?: { words: string; why?: string }; cart?: { words: string; why?: string } }
export interface Labels { startedOn: string | null; date: string | null; columns: string[]; rows: (string | number | null)[][]; latest: Record<string, LabelInfo> }
export interface Offer { words: string; code?: string; percent?: number | null; worksOn?: string | null; conditions: string[] }
export interface StoreOffer { status: string; url?: string; readAt?: string; reason?: string; offers?: Offer[]; personalOffers?: boolean; lastGood?: { date: string; words: string | null } }
export interface Coupons { date: string; offers: Record<string, StoreOffer> }
export interface GoogleFile { connected: boolean; stores: { id: string; name: string; status: 'not_connected' | 'trial' | 'ok' | 'not_available'; sure: number | null }[]; prices: Record<string, { date: string; price?: number; matchedBy?: string; reason?: string }>; searches: { week: number; month: number; mostPerWeek?: number; mostPerMonth?: number }; trends: { date: string; weeks: { from: string; values: Record<string, number | null> }[]; tooFew: string[] } | null }
export interface ResultRow { id: string; label: string; now: number | null; before: number | null; change: number | null }
export interface NikeResults { status: string; checkedAt: string | null; source: string; warning: string | null; quarters: { release: number; url: string; fiscal: string; end: string; endBefore: string; rows: ResultRow[] }[] }
export interface PastCopy { date: string; link?: string; url?: string; store?: string; list?: string; families?: Record<string, { price?: number | null; lowest?: number | null; from?: number | null; position?: number | null; count?: number }> }
export interface Past { label: string; status: string; message: string; copies: PastCopy[] }
export type By = 'ai' | 'rules';
export interface ReportText { key: string; by: By; model: string | null; writtenAt: string; points: { fact: string; text: string }[] }
export interface ReportFact { id: string; kind: 'sale' | 'page' | 'rivals' | 'back' | 'sizes' | 'label'; tone: 'good' | 'bad' | 'steady' | 'none'; direction: 'up' | 'down' | 'steady' | null; group?: GroupId; family?: string; value: number | null; weekly: boolean; words: { name: string; value: string | null; move: string | null; when: string | null } }
export interface Report extends ReportText { updatedAt: string; date: string; day: number; lines: Record<string, string>; facts: ReportFact[]; copies: { weeks: number[]; months: number[] } }
export interface WeekCopy extends ReportText { kind: 'week'; number: number; from: string; to: string; savedAt: string; facts: ReportFact[] }
export interface MonthCopy { kind: 'month'; number: number; from: string; to: string; savedAt: string; key: string; by: By; model: string | null; writtenAt: string; answers: Record<string, { answer: string; line: string }> }
export interface Files { report: Report; products: Products; latest: Latest; history: History; events: Events; families: Families; styles: Styles; rankings: Rankings; health: Health; dicks: Dicks; past: Past; labels: Labels; coupons: Coupons; google: GoogleFile; 'nike-results': NikeResults }
