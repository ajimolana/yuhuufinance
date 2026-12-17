import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AlertCircle, ChevronLeft, Moon, Sun } from 'lucide-react';
import SearchBox from './components/SearchBox';
import Compare from './components/Compare';
import Home from './components/Home';
import Logo from './components/Logo';
import SearchResults from './components/SearchResults';
import StockView from './components/StockView';
import TopProgress from './components/TopProgress';
import { useHideOnScroll, useScrollRestoration } from './lib/scroll';
import { useWatchlist } from './lib/watchlist';
import { clearCache, loadFullHistory, loadStock, parseSearchInput, searchSymbols } from './lib/api';
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, SITE_NAME, SITE_URL, stockDescription, stockPath, stockTitle, tickerFromPath } from './lib/seo';

const RECENT_KEY = 'yuhuu_recent';

// Opened from the home screen as an app: there is no browser Back button, so we show our own.
const INSTALLED =
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);

function readRoute() {
  const p = new URLSearchParams(window.location.search);
  // /stock/BBCA.JK; old ?ticker= links still work and are rewritten to that form on load.
  const ticker = tickerFromPath(window.location.pathname) || p.get('ticker')?.toUpperCase();
  if (ticker) {
    return { page: 'stock', ticker, start: p.get('start'), end: p.get('end'), tab: p.get('tab') };
  }
  if (p.has('compare')) {
    const symbols = (p.get('compare') || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    return { page: 'compare', symbols: [...new Set(symbols)].slice(0, 4) };
  }
  if (p.get('q')) return { page: 'results', query: p.get('q') };
  return { page: 'home' };
}

function routeUrl(route) {
  const p = new URLSearchParams();
  let path = '/';
  if (route.page === 'stock') {
    path = stockPath(route.ticker);
    if (route.start && route.end) {
      p.set('start', route.start);
      p.set('end', route.end);
    }
    if (route.tab) p.set('tab', route.tab);
  } else if (route.page === 'results') {
    p.set('q', route.query);
  } else if (route.page === 'compare') {
    p.set('compare', route.symbols.join(','));
  }
  const qs = p.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Title, description and canonical address for the page being shown. */
function setPageMeta({ title, description, url }) {
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
}

function loadRecent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY)) || [];
  } catch {
    return [];
  }
}

/**
 * The stock to open straight away on Enter: an everyday name the server is sure of
 * ("bca", "bank bca" -> BBCA.JK), or a typed code that matches the top suggestion exactly.
 */
function exactMatch(text, results) {
  const t = text.trim().toUpperCase();
  const top = results[0];
  if (!top) return null;
  if (top.alias) return top.symbol;
  if (/\s/.test(t)) return null;
  const sym = top.symbol.toUpperCase();
  return sym === t || sym.split('.')[0] === t ? top.symbol : null;
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [theme, setTheme] = useState(() => localStorage.getItem('yuhuu_theme') || 'light');
  const [recent, setRecent] = useState(loadRecent);
  const watchlist = useWatchlist();

  // Stock page data
  // full: 'pending' while the long price history loads in the background, then 'ready' or 'failed'.
  const [stock, setStock] = useState({ ticker: null, info: null, history: [], full: 'pending', error: '', loading: false });
  const [refreshing, setRefreshing] = useState(false);

  // Results page data
  const [results, setResults] = useState({ query: null, items: [], loading: false });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('yuhuu_theme', theme);
    // Phone status bar (and installed app's title bar) matches the header.
    const surface = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', surface || '#ffffff');
  }, [theme]);

  // Cross-fade between light and dark where the browser supports view transitions.
  const toggleTheme = () => {
    const apply = () => flushSync(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')));
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.startViewTransition && !calm) document.startViewTransition(apply);
    else apply();
  };

  const { saveScroll, restoreScroll } = useScrollRestoration();
  const headerHidden = useHideOnScroll();
  const depth = useRef(0); // in-app pages we can go back to

  const navigate = useCallback(
    (next, { replace = false } = {}) => {
      const url = routeUrl(next);
      // replace = same page, updated in place (e.g. adding a stock to compare): stay where you are.
      if (replace) window.history.replaceState(null, '', url);
      else {
        saveScroll();
        window.history.pushState(null, '', url);
        depth.current += 1;
      }
      setRoute(next);
      if (!replace) window.scrollTo({ top: 0 });
    },
    [saveScroll],
  );

  useEffect(() => {
    const onPop = () => {
      depth.current = Math.max(0, depth.current - 1);
      setRoute(readRoute());
      restoreScroll();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [restoreScroll]);

  // An old ?ticker=AAPL link: show it at its own address, /stock/AAPL.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('ticker') && route.page === 'stock') {
      window.history.replaceState(window.history.state, '', routeUrl(route));
    }
    // Only on the first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tab title, description and canonical address follow the page.
  const stockName = route.page === 'stock' && stock.ticker === route.ticker ? stock.info?.name : null;
  useEffect(() => {
    if (route.page === 'stock') {
      setPageMeta({
        title: stockTitle(route.ticker, stockName),
        description: stockDescription(route.ticker, stockName),
        url: SITE_URL + stockPath(route.ticker),
      });
    } else if (route.page === 'results') {
      setPageMeta({
        title: `Search results for “${route.query}” · ${SITE_NAME}`,
        description: DEFAULT_DESCRIPTION,
        url: `${SITE_URL}/?q=${encodeURIComponent(route.query)}`,
      });
    } else if (route.page === 'compare') {
      setPageMeta({
        title: route.symbols.length ? `Compare ${route.symbols.join(', ')} · ${SITE_NAME}` : `Compare stocks · ${SITE_NAME}`,
        description: 'See how stocks moved against each other, as % change from the start of the period. Data from Yahoo Finance.',
        url: `${SITE_URL}/?compare=${route.symbols.join(',')}`,
      });
    } else {
      setPageMeta({ title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, url: `${SITE_URL}/` });
    }
  }, [route, stockName]);

  // Load the stock whenever the stock route changes.
  const routeTicker = route.page === 'stock' ? route.ticker : null;
  useEffect(() => {
    if (!routeTicker) return undefined;
    let cancelled = false;
    // Defer so the loading state isn't set synchronously inside the effect.
    const same = (s) => s.ticker === routeTicker;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setStock((s) =>
        same(s) && s.info
          ? s
          : { ticker: routeTicker, info: null, history: [], full: 'pending', error: '', loading: true },
      );
    });
    // Stage 1: info + one year of prices, enough to show the page.
    loadStock(routeTicker)
      .then(({ info, history }) => {
        if (cancelled) return;
        setStock((s) => ({
          ticker: routeTicker,
          info,
          // Coming back to a stock whose full history is already here: keep it.
          history: same(s) && s.full === 'ready' ? s.history : history,
          full: same(s) && s.full === 'ready' ? 'ready' : 'pending',
          error: '',
          loading: false,
        }));
        setRecent((prev) => {
          const next = [routeTicker, ...prev.filter((t) => t !== routeTicker)].slice(0, 6);
          localStorage.setItem(RECENT_KEY, JSON.stringify(next));
          return next;
        });
        // Stage 2: the full history, quietly in the background.
        return loadFullHistory(routeTicker).then(
          (rows) => !cancelled && setStock((s) => (same(s) ? { ...s, history: rows.length ? rows : s.history, full: 'ready' } : s)),
          () => !cancelled && setStock((s) => (same(s) ? { ...s, full: 'failed' } : s)),
        );
      })
      .catch((e) => {
        if (!cancelled) {
          setStock({ ticker: routeTicker, info: null, history: [], full: 'failed', error: e.message, loading: false });
        }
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

  // extra.name (from a suggestion or chip) is shown straight away while the stock loads.
  const openStock = useCallback(
    (symbol, extra = {}) => navigate({ page: 'stock', ticker: symbol.toUpperCase(), ...extra }),
    [navigate],
  );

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
      // If the long history was already here, refresh it too so the chart doesn't shrink to a year.
      const hadFull = stock.full === 'ready';
      const [{ info, history }, full] = await Promise.all([
        loadStock(routeTicker),
        hadFull ? loadFullHistory(routeTicker) : null,
      ]);
      setStock((s) => ({
        ...s,
        info,
        history: full?.length ? full : hadFull ? s.history : history,
        error: '',
        loading: false,
      }));
    } catch (e) {
      setStock((s) => ({ ...s, error: e.message }));
    } finally {
      setRefreshing(false);
    }
  };

  const showStock = route.page === 'stock' && stock.ticker === route.ticker;
  const busy =
    refreshing ||
    (route.page === 'stock' && (!showStock || stock.loading)) ||
    (route.page === 'results' && (results.query !== route.query || results.loading));
  const viewKey = route.page === 'stock' ? `s:${route.ticker}` : route.page === 'results' ? `q:${route.query}` : route.page;

  return (
    <>
      <TopProgress active={busy} />
      <header className={`topbar${headerHidden ? ' is-hidden' : ''}`}>
        <div className="topbar-inner">
          {INSTALLED && route.page !== 'home' && (
            <button
              className="icon-btn back-btn"
              aria-label="Back"
              onClick={() => (depth.current > 0 ? window.history.back() : navigate({ page: 'home' }))}
            >
              <ChevronLeft size={24} />
            </button>
          )}
          <button className="brand" onClick={() => navigate({ page: 'home' })} aria-label="yuhuu finance home">
            <img className="brand-icon" src="/logo.svg" alt="" />
            <Logo variant="oneLine" title="" />
          </button>
          {route.page !== 'home' ? <SearchBox onPick={openStock} onSubmit={submitSearch} /> : <div className="topbar-spacer" />}
          <button
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </header>

      <main className="page">
        <div className="page-view" key={viewKey}>
        {route.page === 'home' && (
          <Home
            onPick={openStock}
            onSubmit={submitSearch}
            recent={recent}
            watchlist={watchlist.list}
            onToggleWatch={watchlist.toggle}
            onClearRecent={() => {
              setRecent([]);
              localStorage.removeItem(RECENT_KEY);
            }}
          />
        )}

        {route.page === 'compare' && (
          <Compare
            symbols={route.symbols}
            theme={theme}
            onOpen={openStock}
            onChange={(symbols) => navigate({ page: 'compare', symbols }, { replace: true })}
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

        {route.page === 'stock' && (!showStock || stock.loading) && !stock.error && (
          <StockSkeleton ticker={route.ticker} name={route.name} />
        )}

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
          <div className="page-view fade-only">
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
              fullHistory={stock.full}
              theme={theme}
              initialRange={route.start && route.end ? { start: route.start, end: route.end } : null}
              initialTab={route.tab}
              onRefresh={refresh}
              refreshing={refreshing}
              watching={watchlist.has(stock.info.ticker)}
              onToggleWatch={() =>
                watchlist.toggle({ symbol: stock.info.ticker, name: stock.info.name, currency: stock.info.currency })
              }
              onCompare={() => navigate({ page: 'compare', symbols: [stock.info.ticker] })}
            />
          </div>
        )}
        </div>

        <p className="footer-note">
          Data from Yahoo Finance, may be delayed. For information only, not investment advice.
        </p>
        {route.page === 'home' && (
          <p className="footer-note footer-credit">
            Made by <a href="https://maulworks.vercel.app">Maulana Raji Shofil Fuadi</a>
          </p>
        )}
      </main>
    </>
  );
}

/**
 * Placeholder shaped like the stock page, so nothing jumps when it loads. What we already know
 * (the code, and the name when it came from a suggestion) shows at once; the grey blocks fade in
 * only if loading takes longer than a moment.
 */
function StockSkeleton({ ticker, name }) {
  return (
    <div className="stock-skeleton" aria-busy="true" aria-label={`Loading ${ticker}`}>
      <section className="stock-header">
        <div style={{ flex: 1 }}>
          {name ? <h1 className="stock-name">{name}</h1> : <div className="skeleton late" style={{ height: 30, width: 'min(420px, 70%)' }} />}
          <div className="stock-title">
            <strong>{ticker}</strong>
            <span className="skeleton late" style={{ height: 22, width: 72 }} />
          </div>
          <div className="skeleton late" style={{ height: 50, width: 'min(300px, 80%)', marginTop: 10 }} />
          <div className="skeleton late" style={{ height: 14, width: 180, marginTop: 10 }} />
        </div>
      </section>
      <div className="skeleton late skeleton-chart" />
      <div className="skeleton late" style={{ height: 150 }} />
    </div>
  );
}
