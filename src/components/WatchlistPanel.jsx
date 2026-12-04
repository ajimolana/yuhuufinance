import { Star } from 'lucide-react';
import Sparkline from './Sparkline';
import DirIcon from './DirIcon';
import { prefetchStock } from '../lib/api';
import { direction, formatPercent, formatPrice } from '../lib/format';
import { useQuotes } from '../lib/useQuotes';

/** The person's saved stocks with today's price and move, newest first. */
export default function WatchlistPanel({ list, onPick, onToggle }) {
  const { data, error, retry } = useQuotes(list.map((w) => w.symbol));

  return (
    <section className="home-section" aria-labelledby="watchlist-title">
      <div className="home-section-head">
        <h2 id="watchlist-title" className="section-title">
          Your watchlist
        </h2>
        <span className="muted home-section-note">
          {list.length} {list.length === 1 ? 'stock' : 'stocks'} · saved on this device
        </span>
      </div>

      {error && (
        <p className="muted" style={{ marginBottom: 8 }}>
          Couldn't load prices.{' '}
          <button className="link-btn" onClick={retry}>
            Try again
          </button>
        </p>
      )}

      <ul className="card quote-list">
        {list.map((w) => {
          const q = data?.[w.symbol];
          const dir = direction(q?.change);
          return (
            <li key={w.symbol} className="quote-row">
              <button
                className="quote-main"
                onClick={() => onPick(w.symbol, { name: w.name })}
                onPointerEnter={() => prefetchStock(w.symbol)}
                onFocus={() => prefetchStock(w.symbol)}
              >
                <span className="quote-id">
                  <strong>{w.symbol}</strong>
                  <small>{w.name}</small>
                </span>
                <span className="quote-spark">{q && <Sparkline values={q.spark} height={28} />}</span>
                <span className="quote-nums">
                  {q ? (
                    <>
                      <span className="num quote-price">
                        {formatPrice(q.price, w.currency)}
                        {w.currency && <small> {w.currency}</small>}
                      </span>
                      <span className={`pill ${dir}`}>
                        <DirIcon dir={dir} size={12} />
                        <span className="num">{formatPercent(q.changePct)}</span>
                      </span>
                    </>
                  ) : error ? (
                    <span className="muted">—</span>
                  ) : (
                    <>
                      <span className="skeleton late" style={{ height: 18, width: 84 }} />
                      <span className="skeleton late" style={{ height: 20, width: 64 }} />
                    </>
                  )}
                </span>
              </button>
              <button
                className="icon-btn star-btn is-on"
                onClick={() => onToggle(w)}
                aria-label={`Remove ${w.symbol} from watchlist`}
                title="Remove from watchlist"
              >
                <Star size={18} fill="currentColor" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
