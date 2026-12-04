import { useEffect, useState } from 'react';
import { AlertCircle, Download } from 'lucide-react';
import { loadOptions } from '../lib/api';
import { direction, formatDate, formatInteger, formatPercent, formatPrice, formatSigned } from '../lib/format';

export default function OptionsPanel({ ticker, expiries, currency, onDownload }) {
  const [expiry, setExpiry] = useState(expiries[0]);
  const [side, setSide] = useState('calls');
  const [state, setState] = useState({ key: null, data: null, error: '' });

  const key = `${ticker}:${expiry}`;
  const loading = state.key !== key;

  useEffect(() => {
    let cancelled = false;
    loadOptions(ticker, expiry)
      .then((data) => !cancelled && setState({ key, data, error: '' }))
      .catch((e) => !cancelled && setState({ key, data: null, error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [ticker, expiry, key]);

  const rows = state.data?.[side] ?? [];

  return (
    <>
      <div className="tab-toolbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <label className="field" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <span className="field-label">Expiry date</span>
            <select className="input" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {expiries.map((d) => (
                <option key={d} value={d}>
                  {formatDate(d)}
                </option>
              ))}
            </select>
          </label>
          <div className="segmented" role="group" aria-label="Option type">
            <button aria-pressed={side === 'calls'} onClick={() => setSide('calls')}>
              Calls
            </button>
            <button aria-pressed={side === 'puts'} onClick={() => setSide('puts')}>
              Puts
            </button>
          </div>
        </div>
        <button className="btn" onClick={() => onDownload(expiry)}>
          <Download size={18} aria-hidden="true" />
          Download options
        </button>
      </div>

      {loading ? (
        <div className="skeleton" style={{ height: 280 }} aria-busy="true" />
      ) : state.error ? (
        <div className="notice notice-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{state.error}</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="empty">No {side} for this expiry date.</div>
      ) : (
        <>
          <p className="muted" style={{ fontSize: '0.85rem', marginBottom: 8 }}>
            Shaded rows are “in the money”. Calls give the right to buy, puts the right to sell, at the strike price.
          </p>
          <div className="table-scroll" style={{ maxHeight: 520 }}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Strike</th>
                  <th scope="col">Last price</th>
                  <th scope="col">Bid</th>
                  <th scope="col">Ask</th>
                  <th scope="col">Change</th>
                  <th scope="col">Volume</th>
                  <th scope="col">Open interest</th>
                  <th scope="col">Implied volatility</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.contractSymbol || r.strike} className={r.inTheMoney ? 'itm' : undefined}>
                    <td style={{ fontWeight: 600 }}>{formatPrice(r.strike, currency)}</td>
                    <td>{formatPrice(r.lastPrice, currency)}</td>
                    <td>{formatPrice(r.bid, currency)}</td>
                    <td>{formatPrice(r.ask, currency)}</td>
                    <td className={direction(r.change)}>{formatSigned(r.change, currency, r.lastPrice)}</td>
                    <td>{formatInteger(r.volume)}</td>
                    <td>{formatInteger(r.openInterest)}</td>
                    <td>{r.impliedVolatility != null ? formatPercent(r.impliedVolatility * 100, { signed: false }) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
