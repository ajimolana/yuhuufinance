import { Clock, X } from 'lucide-react';
import SearchBox from './SearchBox';
import Logo from './Logo';
import MarketOverview from './MarketOverview';
import WatchlistPanel from './WatchlistPanel';
import { prefetchStock } from '../lib/api';

const POPULAR = [
  { symbol: '^JKSE', label: 'IHSG' },
  { symbol: 'BBCA.JK', label: 'BCA' },
  { symbol: 'BBRI.JK', label: 'BRI' },
  { symbol: 'BMRI.JK', label: 'Mandiri' },
  { symbol: 'TLKM.JK', label: 'Telkom' },
  { symbol: 'AAPL', label: 'Apple' },
  { symbol: 'NVDA', label: 'Nvidia' },
  { symbol: 'BTC-USD', label: 'Bitcoin' },
];

export default function Home({ onPick, onSubmit, recent, onClearRecent, watchlist, onToggleWatch }) {
  return (
    <section className="home">
      <div>
        <Logo variant="stacked" knockout="var(--bg)" />
        <h1>Download any stock's history</h1>
        <p className="lead">
          Prices for IDX and global stocks from Yahoo Finance, ready for Excel or CSV. Any date range, one click.
        </p>
      </div>

      <SearchBox large autoFocus onPick={onPick} onSubmit={onSubmit} />

      {watchlist.length > 0 && <WatchlistPanel list={watchlist} onPick={onPick} onToggle={onToggleWatch} />}

      <MarketOverview onPick={onPick} />

      {recent.length > 0 && (
        <div className="chip-group">
          <span className="chip-group-label">
            Recently viewed
            <button className="link-btn" style={{ marginLeft: 8, fontSize: '0.8rem' }} onClick={onClearRecent}>
              <X size={12} style={{ verticalAlign: '-1px' }} /> Clear
            </button>
          </span>
          <div className="chips">
            {recent.map((s) => (
              <button
                key={s}
                className="chip"
                onClick={() => onPick(s)}
                onPointerEnter={() => prefetchStock(s)}
                onFocus={() => prefetchStock(s)}
              >
                <Clock size={14} aria-hidden="true" />
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="chip-group">
        <span className="chip-group-label">Popular</span>
        <div className="chips">
          {POPULAR.map((p) => (
            <button
              key={p.symbol}
              className="chip"
              onClick={() => onPick(p.symbol)}
              onPointerEnter={() => prefetchStock(p.symbol)}
              onFocus={() => prefetchStock(p.symbol)}
            >
              {p.label} <small>{p.symbol}</small>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
