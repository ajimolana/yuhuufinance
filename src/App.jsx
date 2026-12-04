import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Moon, Sun } from 'lucide-react';
import SearchBox from './components/SearchBox';
import Home from './components/Home';
import Logo from './components/Logo';
import SearchResults from './components/SearchResults';
import StockView from './components/StockView';
import { clearCache, loadStock, parseSearchInput, searchSymbols } from './lib/api';

const RECENT_KEY = 'yuhuu_recent';

function readRoute() {
  const p = new URLSearchParams(window.location.search);
  if (p.get('ticker')) {
    return {
      page: 'stock',
      ticker: p.get('ticker').toUpperCase(),
      start: p.get('start'),
      end: p.get('end'),
      tab: p.get('tab'),
    };
  }
  if (p.get('q')) return { page: 'results', query: p.get('q') };
  return { page: 'home' };
}

function routeUrl(route) {
  const p = new URLSearchParams();
  if (route.page === 'stock') {
    p.set('ticker', route.ticker);
    if (route.start && route.end) {
      p.set('start', route.start);
      p.set('end', route.end);
    }
    if (route.tab) p.set('tab', route.tab);
  } else if (route.page === 'results') {
    p.set('q', route.query);
  }
  const qs = p.toString();
  return qs ? `?${qs}` : window.location.pathname;
}

function loadRecent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY)) || [];
  } catch {
    return [];
  }
}

/** A typed code like "AAPL" or "BBCA" (for BBCA.JK) that matches the top suggestion exactly. */
function exactMatch(text, results) {
  const t = text.trim().toUpperCase();
  const top = results[0];
  if (!top || /\s/.test(t)) return null;
  if (top.alias) return top.symbol; // e.g. "bca" -> BBCA.JK
  const sym = top.symbol.toUpperCase();
  return sym === t || sym.split('.')[0] === t ? top.symbol : null;
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [theme, setTheme] = useState(() => localStorage.getItem('yuhuu_theme') || 'light');
  const [recent, setRecent] = useState(loadRecent);

  // Stock page data
  const [stock, setStock] = useState({ ticker: null, info: null, history: [], error: '', loading: false });
  const [refreshing, setRefreshing] = useState(false);

  // Results page data
  const [results, setResults] = useState({ query: null, items: [], loading: false });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('yuhuu_theme', theme);
  }, [theme]);

  const navigate = useCallback((next, { replace = false } = {}) => {
    const url = routeUrl(next);
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
    setRoute(next);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(readRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Load the stock whenever the stock route changes.
  const routeTicker = route.page === 'stock' ? route.ticker : null;
  useEffect(() => {
    if (!routeTicker) return undefined;
    let cancelled = false;
    // Defer so the loading state isn't set synchronously inside the effect.
    Promise.resolve().then(() => {
      if (cancelled) return;
      setStock((s) => (s.ticker === routeTicker && s.info ? s : { ticker: routeTicker, info: null, history: [], error: '', loading: true }));
    });
    loadStock(routeTicker)
      .then(({ info, history }) => {
        if (cancelled) return;
        setStock({ ticker: routeTicker, info, history, error: '', loading: false });
        setRecent((prev) => {
          const next = [routeTicker, ...prev.filter((t) => t !== routeTicker)].slice(0, 6);
          localStorage.setItem(RECENT_KEY, JSON.stringify(next));
          return next;
        });
      })
      .catch((e) => {
        if (!cancelled) setStock({ ticker: routeTicker, info: null, history: [], error: e.message, loading: false });
      });
    return () => {
      cancelled = true;
    };
  }, [routeTicker]);

  // Load search results whenever the results route changes.
  const routeQuery = route.page === 'results' ? route.query : null;
  useEffect(() => {
    if (!routeQuery) return undefined;
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) setResults({ query: routeQuery, items: [], loading: true });
    });
    searchSymbols(routeQuery, controller.signal)
      .then((items) => setResults({ query: routeQuery, items, loading: false }))
      .catch(() => {
        if (!controller.signal.aborted) setResults({ query: routeQuery, items: [], loading: false });
      });
    return () => controller.abort();
  }, [routeQuery]);

  const openStock = useCallback((symbol, extra = {}) => navigate({ page: 'stock', ticker: symbol.toUpperCase(), ...extra }), [navigate]);

  // Enter pressed without choosing a suggestion.
  const submitSearch = useCallback(
    async (text) => {
      const parsed = parseSearchInput(text);
      if (text.includes('finance.yahoo.com')) {
        openStock(parsed.ticker, {
          start: parsed.start,
          end: parsed.end,
          tab: parsed.wantsOptions ? 'options' : undefined,
        });
        return;
      }
      try {
        const found = await searchSymbols(text.trim());
        const exact = exactMatch(text, found);
        if (exact) {
          openStock(exact);
          return;
        }
      } catch {
        /* fall through to the results page */
      }
      navigate({ page: 'results', query: text.trim() });
    },
    [navigate, openStock],
  );

  const refresh = async () => {
    if (!routeTicker) return;
    setRefreshing(true);
    clearCache(routeTicker);
    try {
      const { info, history } = await loadStock(routeTicker);
      setStock({ ticker: routeTicker, info, history, error: '', loading: false });
    } catch (e) {
      setStock((s) => ({ ...s, error: e.message }));
    } finally {
      setRefreshing(false);
    }
  };

  const showStock = route.page === 'stock' && stock.ticker === route.ticker;

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" onClick={() => navigate({ page: 'home' })} aria-label="yuhuu finance home">
            <img className="brand-icon" src="/logo.svg" alt="" />
            <Logo variant="oneLine" title="" />
          </button>
          {route.page !== 'home' ? <SearchBox onPick={openStock} onSubmit={submitSearch} /> : <div className="topbar-spacer" />}
          <button
            className="icon-btn"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </header>

      <main className="page">
        {route.page === 'home' && (
          <Home
            onPick={openStock}
            onSubmit={submitSearch}
            recent={recent}
            onClearRecent={() => {
              setRecent([]);
              localStorage.removeItem(RECENT_KEY);
            }}
          />
        )}

        {route.page === 'results' && (
          <SearchResults
            query={route.query}
            results={results.query === route.query ? results.items : []}
            loading={results.query !== route.query || results.loading}
            onPick={openStock}
          />
        )}

        {route.page === 'stock' && (!showStock || stock.loading) && !stock.error && <StockSkeleton />}

        {route.page === 'stock' && showStock && stock.error && !stock.info && (
          <div className="notice notice-error" role="alert">
            <AlertCircle size={20} aria-hidden="true" />
            <div>
              <strong>Couldn't load {route.ticker}</strong>
              <p>{stock.error}</p>
              <button className="link-btn" style={{ marginTop: 6 }} onClick={() => navigate({ page: 'results', query: route.ticker })}>
                Search for “{route.ticker}” instead
              </button>
            </div>
          </div>
        )}

        {route.page === 'stock' && showStock && stock.info && (
          <>
            {stock.error && (
              <div className="notice notice-error" role="alert">
                <AlertCircle size={20} aria-hidden="true" />
                <span>{stock.error}</span>
              </div>
            )}
            <StockView
              key={stock.ticker}
              info={stock.info}
              history={stock.history}
              theme={theme}
              initialRange={route.start && route.end ? { start: route.start, end: route.end } : null}
              initialTab={route.tab}
              onRefresh={refresh}
              refreshing={refreshing}
            />
          </>
        )}

        <p className="footer-note">
          Data from Yahoo Finance, may be delayed. For information only, not investment advice.
        </p>
      </main>
    </>
  );
}

function StockSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="skeleton" style={{ height: 28, width: '40%' }} />
      <div className="skeleton" style={{ height: 52, width: '30%' }} />
      <div className="skeleton" style={{ height: 420 }} />
      <div className="skeleton" style={{ height: 140 }} />
    </div>
  );
}
