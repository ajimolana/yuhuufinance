import DirIcon from './DirIcon';
import Sparkline from './Sparkline';
import { prefetchStock } from '../lib/api';
import { direction, formatPercent, formatPrice } from '../lib/format';
import { useQuotes } from '../lib/useQuotes';

const MARKETS = [
  { symbol: '^JKSE', name: 'IHSG', sub: 'Jakarta' },
  { symbol: '^GSPC', name: 'S&P 500', sub: 'United States' },
  { symbol: '^IXIC', name: 'Nasdaq', sub: 'United States' },
  { symbol: 'IDR=X', name: 'USD/IDR', sub: 'Rupiah per dollar' },
  { symbol: 'BTC-USD', name: 'Bitcoin', sub: 'In US dollars' },
];

const SYMBOLS = MARKETS.map((m) => m.symbol);

/** Today's markets at a glance: main indexes, the rupiah and bitcoin, each with a month sparkline. */
export default function MarketOverview({ onPick }) {
  const { data, error, retry } = useQuotes(SYMBOLS);

  return (
    <section className="home-section" aria-labelledby="markets-title">
      <div className="home-section-head">
        <h2 id="markets-title" className="section-title">
          Markets today
        </h2>
        <span className="muted home-section-note">Line shows the last month</span>
      </div>

      {error ? (
        <p className="muted">
          Couldn't load market prices.{' '}
          <button className="link-btn" onClick={retry}>
            Try again
          </button>
        </p>
      ) : (
        <ul className="market-row">
          {MARKETS.map((m) => {
            const q = data?.[m.symbol];
            const dir = direction(q?.change);
            return (
              <li key={m.symbol}>
                <button
                  className="market-card"
                  onClick={() => onPick(m.symbol, { name: m.name })}
                  onPointerEnter={() => prefetchStock(m.symbol)}
                  onFocus={() => prefetchStock(m.symbol)}
                  aria-label={q?.price != null ? `${m.name} ${formatPrice(q.price)}, ${formatPercent(q.changePct)} today` : m.name}
                >
                  <span className="market-name">
                    <strong>{m.name}</strong>
                    <small>{m.sub}</small>
                  </span>
                  {q ? (
                    <>
                      <span className="market-price num">{formatPrice(q.price)}</span>
                      <span className={`change ${dir}`}>
                        <DirIcon dir={dir} />
                        <span className="num">{formatPercent(q.changePct)}</span>
                      </span>
                      <Sparkline values={q.spark} />
                    </>
                  ) : (
                    <>
                      <span className="skeleton late" style={{ height: 22, width: '70%' }} />
                      <span className="skeleton late" style={{ height: 16, width: '45%' }} />
                      <span className="skeleton late" style={{ height: 32 }} />
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
