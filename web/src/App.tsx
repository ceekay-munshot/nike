import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CloudOff, Home, Percent, Ruler, Search, Swords, Trophy, Wrench } from 'lucide-react';
import { allDays, dayNumber } from '@shared/measure.mjs';
import { AppContext, type App as AppData } from './lib/app';
import type { Calc } from './lib/calc';
import { useFiles } from './lib/data';
import { useRoute } from './lib/state';
import { HoverProvider } from './components/charts/Hover';
import { CalcSheet } from './components/CalcSheet';
import { Header } from './components/Header';
import { FamilyPanel, HealthPanel, ShoePanel } from './components/Panels';
import { Card, Empty, Loading } from './components/ui/Card';
import { Tabs, type TabDef } from './components/ui/Tabs';

const TABS: (TabDef & { page: React.LazyExoticComponent<(p: { route: string[] }) => JSX.Element> })[] = [
  { key: 'big-picture', label: 'Big Picture', icon: Home, page: lazy(() => import('./tabs/BigPicture')) },
  { key: 'discounts', label: 'Discounts', icon: Percent, page: lazy(() => import('./tabs/Discounts')) },
  { key: 'sizes', label: 'Sizes & Stock', icon: Ruler, page: lazy(() => import('./tabs/Sizes')) },
  { key: 'nike-vs-rivals', label: 'Nike vs Rivals', icon: Swords, page: lazy(() => import('./tabs/Rivals')) },
  { key: 'popularity', label: 'Popularity', icon: Trophy, page: lazy(() => import('./tabs/Popularity')) },
  { key: 'shoe-finder', label: 'Shoe Finder', icon: Search, page: lazy(() => import('./tabs/ShoeFinder')) },
];

/** If one tab breaks, the rest of the page keeps working. */
class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <Card><Empty icon={Wrench}>This part could not be shown. The other tabs still work.</Empty></Card> : this.props.children; }
}

type Open = { kind: 'shoe' | 'family'; id: string } | { kind: 'health' } | null;

export function App() {
  const [route, go] = useRoute();
  const tab = TABS.find((t) => t.key === route[0]) ?? TABS[0];
  const { data, loading } = useFiles('products', 'latest', 'health');
  const { products, latest, health } = data;
  const [panel, setPanel] = useState<Open>(null);
  const [calc, setCalc] = useState<Calc | null>(null);
  // Day 1 is the first day any of our shoes was listed at any store.
  const start = useMemo(() => (products?.shoes ?? []).flatMap((s) => Object.values(s.stores ?? {}).map((x) => x.firstListed)).filter((d): d is string => !!d).sort()[0] ?? latest?.date ?? '', [products, latest]);
  const date = latest?.date ?? health?.date ?? '';
  const openShoe = useCallback((id: string) => setPanel({ kind: 'shoe', id }), []);
  const openFamily = useCallback((id: string) => setPanel({ kind: 'family', id }), []);
  const app = useMemo<AppData | null>(() => (products?.shoes && products.families && date ? { products, latest, health, start, date, day: dayNumber(start, date), days: allDays(start, date), openShoe, openFamily, openCalc: setCalc, go } : null), [products, latest, health, start, date, openShoe, openFamily, go]);
  useEffect(() => { document.title = `${tab.label} · Nike Shelf Tracker`; }, [tab.label]);
  const Page = tab.page;
  const shoe = app && panel?.kind === 'shoe' ? app.products.shoes.find((s) => s.code === panel.id) : undefined;
  return (
    <HoverProvider>
      <Header updated={latest?.updatedAt ?? health?.updatedAt} day={app?.day ?? 0} health={health} date={date} onHealth={() => app && setPanel({ kind: 'health' })} />
      <nav className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/95 shadow-[0_4px_12px_rgba(20,33,61,0.05)] backdrop-blur"><div className="mx-auto max-w-[1240px] px-1 sm:px-3"><Tabs tabs={TABS} active={tab.key} onChange={(k) => { go([k]); window.scrollTo({ top: 0 }); }} /></div></nav>
      <main className="mx-auto max-w-[1240px] px-4 pb-10 pt-5 sm:px-6">
        {loading ? <Loading /> : !app ? <Card><Empty icon={CloudOff}>The data could not be opened. Please try again in a few minutes.</Empty></Card> : (
          <AppContext.Provider value={app}>
            <Safe key={tab.key}><Suspense fallback={<Loading />}><div className="animate-fade-up"><Page route={route[0] === tab.key ? route.slice(1) : []} /></div></Suspense></Safe>
            {shoe && <ShoePanel shoe={shoe} onClose={() => setPanel(null)} />}
            {panel?.kind === 'family' && <FamilyPanel id={panel.id} onClose={() => setPanel(null)} />}
            {panel?.kind === 'health' && <HealthPanel onClose={() => setPanel(null)} />}
            {calc && <CalcSheet calc={calc} onClose={() => setCalc(null)} />}
          </AppContext.Provider>
        )}
      </main>
      <footer className="mx-auto max-w-[1240px] px-4 pb-8 text-center text-label text-grey sm:px-6">We track prices and sizes, not sales. Shoe photos belong to the brands and stores.</footer>
    </HoverProvider>
  );
}
