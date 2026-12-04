import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import CompareChart from './CompareChart';
import DirIcon from './DirIcon';
import SearchBox from './SearchBox';
import { loadFullHistory, loadStock, searchSymbols } from '../lib/api';
import { PRESETS, presetRange, presetTitle } from '../lib/periods';
import { direction, formatDate, formatPct } from '../lib/format';

const MAX_COMPARE = 4;
// Categorical slots, validated for both themes (see --series-* in index.css). A stock keeps its
// colour while others are added or removed.
const SLOTS = ['--series-1', '--series-2', '--series-3', '--series-4'];

/** How several stocks moved, side by side, in % from the start of the period. */
export default function Compare({ symbols, onChange, onOpen, theme }) {
  const [preset, setPreset] = useState('1Y');
  const [resetToken, setResetToken] = useState(0);
  const [stocks, setStocks] = useState({}); // symbol -> { info, history, full, error }

  // Colour follows the stock, not its position.
  const [slots, setSlots] = useState({});
  if (symbols.some((s) => slots[s] == null) || Object.keys(slots).some((s) => !symbols.includes(s))) {
    const next = Object.fromEntries(Object.entries(slots).filter(([s]) => symbols.includes(s)));
    for (const s of symbols) {
      if (next[s] == null) next[s] = [0, 1, 2, 3].find((i) => !Object.values(next).includes(i)) ?? 0;
    }
    setSlots(next);
  }

  useEffect(() => {
    let off = false;
    const put = (symbol, patch) => !off && setStocks((all) => ({ ...all, [symbol]: { ...all[symbol], ...patch } }));
    for (const symbol of symbols) {
      loadStock(symbol)
        .then(({ info, history }) => {
          put(symbol, { info, history, full: 'pending', error: '' });
          return loadFullHistory(symbol).then(
            (rows) => put(symbol, { history: rows.length ? rows : history, full: 'ready' }),
            () => put(symbol, { full: 'failed' }),
          );
        })
        .catch((e) => put(symbol, { error: e.message, full: 'failed' }));
    }
    return () => {
      off = true;
    };
  }, [symbols]);

  const loaded = symbols.filter((s) => stocks[s]?.info && stocks[s].history?.length);
  const needsFull = preset === '5Y' || preset === 'MAX';
  const pending = needsFull && loaded.some((s) => stocks[s].full === 'pending');

  const loadedKey = loaded.join(',');
  const { series, range } = useMemo(() => {
    const loaded = loadedKey ? loadedKey.split(',') : [];
    if (!loaded.length) return { series: [], range: null };
    const first = loaded.map((s) => stocks[s].history[0].Date.slice(0, 10)).sort().at(-1); // all have data from here
    const last = loaded.map((s) => stocks[s].history.at(-1).Date.slice(0, 10)).sort().at(-1);
    const r = presetRange(preset, first, last);
    const out = loaded.map((symbol) => {
      const rows = stocks[symbol].history.filter((row) => {
        const d = row.Date.slice(0, 10);
        return d >= r.start && d <= r.end && typeof row.Close === 'number';
      });
      const base = rows[0]?.Close;
      const points = base ? rows.map((row) => ({ time: row.Date.slice(0, 10), value: (row.Close / base - 1) * 100 })) : [];
      return { symbol, color: SLOTS[slots[symbol] ?? 0], points, change: points.at(-1)?.value };
    });
    return { series: out, range: r };
  }, [loadedKey, stocks, preset, slots]);

  const add = (symbol) => {
    const s = symbol.toUpperCase();
    if (!symbols.includes(s) && symbols.length < MAX_COMPARE) onChange([...symbols, s]);
  };
  const remove = (symbol) => onChange(symbols.filter((s) => s !== symbol));
  // Enter without picking a suggestion: take the best match ("bri" -> BBRI.JK), as the main search does.
  const addBestMatch = async (text) => {
    try {
      const top = (await searchSymbols(text.trim()))[0];
      if (top) add(top.symbol);
    } catch {
      /* offline: nothing to add */
    }
  };

  return (
    <section className="compare">
      <div className="results-head">
        <h1>Compare</h1>
        <p className="muted">How much each one went up or down, in %, from the start of the period.</p>
      </div>

      <ul className="compare-legend">
        {symbols.map((symbol) => {
          const st = stocks[symbol];
          const s = series.find((x) => x.symbol === symbol);
          const dir = direction(s?.change);
          return (
            <li key={symbol} className="compare-item">
              <span className="swatch swatch-line" style={{ background: `var(${SLOTS[slots[symbol] ?? 0]})` }} />
              <button className="compare-name" onClick={() => onOpen(symbol, { name: st?.info?.name })}>
                <strong>{symbol}</strong>
                <small>{st?.error ? 'Couldn’t load' : st?.info?.name || '…'}</small>
              </button>
              {s && !pending && (
                <span className={`change ${dir}`}>
                  <DirIcon dir={dir} />
                  <span className="num">{formatPct(s.change)}</span>
                </span>
              )}
              <button className="icon-btn" onClick={() => remove(symbol)} aria-label={`Remove ${symbol}`}>
                <X size={16} />
              </button>
            </li>
          );
        })}
        {symbols.length < MAX_COMPARE && (
          <li className="compare-add">
            <SearchBox
              onPick={(sym) => add(sym)}
              onSubmit={addBestMatch}
              placeholder={symbols.length ? 'Add a stock to compare' : 'Search a stock to start'}
            />
          </li>
        )}
      </ul>

      <section className={`card chart-card${pending ? ' is-pending' : ''}`} aria-label="Comparison chart" aria-busy={pending}>
        {pending && <div className="card-progress" aria-hidden="true" />}
        <div className="chart-toolbar">
          <div className="segmented" role="group" aria-label="Time period">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                title={p.title}
                aria-pressed={preset === p.id}
                onClick={() => {
                  setPreset(p.id);
                  setResetToken((n) => n + 1);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <div className="chart-summary">
          <span>
            {presetTitle(preset)}
            {range && !pending && ` · ${formatDate(range.start)} – ${formatDate(range.end)}`}
          </span>
          {pending && <span className="muted">Loading older prices…</span>}
        </div>
        {series.length ? (
          <CompareChart series={series} theme={theme} resetToken={resetToken} />
        ) : (
          <div className="chart-wrap">
            {symbols.length > 0 && symbols.some((s) => !stocks[s]) && <div className="skeleton late" style={{ height: '100%' }} />}
          </div>
        )}
        <div className="chart-footer">
          <span className="muted" style={{ fontSize: '0.85rem' }}>
            {symbols.length < 2
              ? 'Add another stock above to compare.'
              : 'Each line starts at 0 % on the first day, so different prices and currencies compare fairly.'}
          </span>
        </div>
      </section>
    </section>
  );
}
