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

const STEPS = [
  { title: 'Search', text: 'Type a company name or stock code. Suggestions appear as you type.' },
  { title: 'Explore', text: 'See the price, how it moved, and key numbers on one page.' },
  { title: 'Download', text: 'Save the price history to Excel or CSV for any date range.' },
];

export default function Home({ onPick, onSubmit, recent, onClearRecent, watchlist, onToggleWatch }) {
  return (
    <section className="home">
      <div>
        <Logo variant="stacked" knockout="var(--bg)" />
        <h1>Look up any stock</h1>
        <p className="lead">
          Prices, charts and history from Yahoo Finance, for Indonesian (IDX) and global markets. Download it all to
          Excel in one click.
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

      <div className="how-it-works">
        {STEPS.map((s, i) => (
          <div key={s.title} className="card how-step">
            <span className="how-step-num">{i + 1}</span>
            <div>
              <strong>{s.title}</strong>
              <p>{s.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
