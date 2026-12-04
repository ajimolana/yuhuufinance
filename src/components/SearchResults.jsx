import { ChevronRight, SearchX } from 'lucide-react';
import { prefetchStock, typeLabel } from '../lib/api';

export default function SearchResults({ query, results, loading, onPick }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="results-head">
        <h1>Results for “{query}”</h1>
        {!loading && results.length > 0 && (
          <p className="muted">
            {results.length} match{results.length === 1 ? '' : 'es'}. Choose the one you mean.
          </p>
        )}
      </div>

      <div className="card">
        {loading ? (
          <ul className="results-list" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="result-item" style={{ padding: '18px 20px' }}>
                <div className="skeleton" style={{ height: 22, width: `${70 - i * 10}%` }} />
              </li>
            ))}
          </ul>
        ) : results.length === 0 ? (
          <div className="empty">
            <SearchX size={36} aria-hidden="true" />
            <strong style={{ color: 'var(--text)' }}>No matches found</strong>
            <p>Check the spelling, or try the company's short name (e.g. “Mandiri”) or its code (e.g. “BMRI”).</p>
          </div>
        ) : (
          <ul className="results-list">
            {results.map((r) => (
              <li key={r.symbol} className="result-item">
                <button
                  onClick={() => onPick(r.symbol, { name: r.name })}
                  onPointerEnter={() => prefetchStock(r.symbol)}
                  onFocus={() => prefetchStock(r.symbol)}
                >
                  <span className="result-symbol">{r.symbol}</span>
                  <span className="result-name">
                    {r.name}
                    <small>{r.exchange}</small>
                  </span>
                  <span className="badge">{typeLabel(r.type)}</span>
                  <ChevronRight size={18} className="muted" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
