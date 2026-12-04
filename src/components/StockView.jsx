import { useMemo, useState } from 'react';
import { CalendarRange, Download, GitCompareArrows, RotateCw, Star } from 'lucide-react';
import DirIcon from './DirIcon';
import PriceChart from './PriceChart';
import HistoryTable from './HistoryTable';
import OptionsPanel from './OptionsPanel';
import DownloadDialog from './DownloadDialog';
import { PRESETS, presetRange, presetTitle } from '../lib/periods';
import {
  direction,
  formatCompact,
  formatDate,
  formatInteger,
  formatPercent,
  formatPrice,
  formatSigned,
  isNum,
  marketStatusText,
} from '../lib/format';

const SMA_DAYS = 50;

function withSMA(rows) {
  let sum = 0;
  return rows.map((r, i) => {
    sum += r.Close ?? 0;
    if (i >= SMA_DAYS) sum -= rows[i - SMA_DAYS].Close ?? 0;
    return { ...r, sma: i >= SMA_DAYS - 1 ? sum / SMA_DAYS : null };
  });
}

const ChangeIcon = DirIcon;

// One plain sentence per number, shown when its label is tapped.
const HELP = {
  prevClose: 'The price when the market closed on the last trading day.',
  open: 'The first price when the market opened today.',
  dayRange: 'The lowest and highest price today. The dot shows where the price is now.',
  yearRange: 'The lowest and highest price over the last 52 weeks. The dot shows where the price is now.',
  volume: 'How many shares changed hands today. More volume means more people are trading it.',
  marketCap: 'What the whole company is worth on the market: the share price times all its shares.',
  pe: 'Price divided by profit per share over the last year. A higher number means investors pay more for each unit of profit.',
  eps: 'Earnings per share: the company’s profit over the last 12 months, divided by its number of shares.',
  dividend: 'Cash the company paid out to shareholders over a year, as a percentage of today’s price.',
  target: 'The average price analysts expect in a year. It is a forecast, not a promise.',
  since: 'The first day Yahoo Finance has prices for. Downloads can go back this far.',
};

/** A key number. Tapping the label shows what it means. */
function Stat({ label, help, value, plain = false, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="stat">
      <div className="stat-label">
        {help ? (
          <button className="term" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {label}
          </button>
        ) : (
          label
        )}
      </div>
      <div className={`stat-value${plain ? '' : ' num'}`}>{value}</div>
      {children}
      {open && <p className="term-tip">{help}</p>}
    </div>
  );
}

function RangeStat({ label, help, low, high, value, currency }) {
  const pct = isNum(low) && isNum(high) && isNum(value) && high > low ? ((value - low) / (high - low)) * 100 : null;
  return (
    <Stat label={label} help={help} value={`${formatPrice(low, currency)} – ${formatPrice(high, currency)}`}>
      {pct != null && (
        <div className="range-bar" aria-hidden="true">
          <span style={{ left: `${Math.min(100, Math.max(0, pct))}%` }} />
        </div>
      )}
    </Stat>
  );
}

/**
 * fullHistory: 'pending' while only the last year of prices is here (the rest loads in the
 * background), then 'ready', or 'failed' if the long history couldn't be loaded.
 */
export default function StockView({
  info,
  history,
  fullHistory = 'ready',
  theme,
  initialRange,
  initialTab,
  onRefresh,
  refreshing,
  watching = false,
  onToggleWatch,
  onCompare,
}) {
  const currency = info.currency;
  const firstDate = history[0]?.Date?.slice(0, 10);
  const lastDate = history.at(-1)?.Date?.slice(0, 10);
  // Earliest date we can honestly offer: unknown until the full history is here.
  const minDate = fullHistory === 'pending' ? undefined : firstDate;

  const [preset, setPreset] = useState(initialRange ? 'CUSTOM' : '1Y');
  const [custom, setCustom] = useState(initialRange || null);
  const [showCustom, setShowCustom] = useState(Boolean(initialRange));
  const [mode, setMode] = useState(() => localStorage.getItem('yuhuu_chart') || 'line');
  const [showVolume, setShowVolume] = useState(true);
  const [showSMA, setShowSMA] = useState(false);
  const [tab, setTab] = useState(initialTab === 'options' && info.options?.length ? 'options' : 'history');
  const [aboutOpen, setAboutOpen] = useState(false);
  const [dialog, setDialog] = useState(null); // { kind, expiry? }

  const range = useMemo(() => {
    if (!firstDate) return null;
    if (preset === 'CUSTOM' && custom) return custom;
    return presetRange(preset === 'CUSTOM' ? '1Y' : preset, firstDate, lastDate);
  }, [preset, custom, firstDate, lastDate]);

  const allWithSMA = useMemo(() => withSMA(history), [history]);
  const rows = useMemo(() => {
    if (!range) return [];
    return allWithSMA.filter((r) => {
      const d = r.Date.slice(0, 10);
      return d >= range.start && d <= range.end;
    });
  }, [allWithSMA, range]);

  // Today's move vs previous close.
  const price = info.currentPrice ?? history.at(-1)?.Close;
  const prev = info.previousClose;
  const dayChange = isNum(price) && isNum(prev) ? price - prev : null;
  const dayPct = isNum(dayChange) && prev ? (dayChange / prev) * 100 : null;
  const dayDir = direction(dayChange);

  // Flash the price softly green/red when a refresh changes it (not on first show).
  const [shownPrice, setShownPrice] = useState(price);
  const [flash, setFlash] = useState(null);
  if (price !== shownPrice) {
    setShownPrice(price);
    if (isNum(price) && isNum(shownPrice)) {
      setFlash((f) => ({ dir: price > shownPrice ? 'up' : 'down', n: (f?.n ?? 0) + 1 }));
    }
  }

  // 5Y, Max or older custom dates need the long history; until it arrives, say so instead of
  // showing a year of data under a "5 years" label.
  const needsFull =
    preset === '5Y' || preset === 'MAX' || (preset === 'CUSTOM' && range && firstDate && range.start < firstDate);
  const pending = needsFull && fullHistory === 'pending';

  // Move across the selected chart period.
  const firstClose = rows.find((r) => isNum(r.Close))?.Close;
  const lastClose = rows.findLast((r) => isNum(r.Close))?.Close;
  const periodChange = isNum(firstClose) && isNum(lastClose) ? lastClose - firstClose : null;
  const periodPct = isNum(periodChange) && firstClose ? (periodChange / firstClose) * 100 : null;
  const periodDir = direction(periodChange);

  const [resetToken, setResetToken] = useState(0);
  const choosePreset = (id) => {
    setPreset(id);
    setResetToken((n) => n + 1);
    setShowCustom(false);
  };

  const setCustomDate = (key, value) => {
    const next = { ...(range || {}), [key]: value };
    setCustom(next);
    setPreset('CUSTOM');
  };

  const chooseMode = (m) => {
    setMode(m);
    localStorage.setItem('yuhuu_chart', m);
  };

  const hasOptions = info.options?.length > 0;
  const summary = info.longBusinessSummary || '';
  const longSummary = summary.length > 320;

  return (
    <>
      {/* Header: who, price, today's move, main action */}
      <section className="stock-header">
        <div>
          <h1 className="stock-name">{info.longName || info.name}</h1>
          <div className="stock-title">
            <strong style={{ color: 'var(--text)' }}>{info.ticker}</strong>
            {info.exchange && <span className="badge">{info.exchange}</span>}
            {info.sector && <span className="badge">{info.sector}</span>}
            {onToggleWatch && (
              <button
                className={`btn btn-sm watch-btn${watching ? ' is-on' : ''}`}
                aria-pressed={watching}
                onClick={onToggleWatch}
                title={watching ? 'Remove from your watchlist' : 'Keep it on your home page'}
              >
                <Star size={15} fill={watching ? 'currentColor' : 'none'} aria-hidden="true" />
                {watching ? 'Watching' : 'Watch'}
              </button>
            )}
          </div>
          <div className="price-row">
            <span key={flash?.n} className={`price num${flash ? ` flash-${flash.dir}` : ''}`}>
              {formatPrice(price, currency)}
              <span className="price-currency">{currency}</span>
            </span>
            {dayChange != null && (
              <span className={`change change-big ${dayDir}`} title="Change today vs. previous close">
                <ChangeIcon dir={dayDir} size={22} />
                <span className="num">
                  {formatSigned(dayChange, currency, price)} ({formatPercent(dayPct)})
                </span>
              </span>
            )}
          </div>
          <p className="price-note">{marketStatusText(info) || 'Prices may be delayed.'}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={onRefresh} disabled={refreshing} aria-label="Refresh data">
            <RotateCw size={18} className={refreshing ? 'spin' : undefined} aria-hidden="true" />
            Refresh
          </button>
          <button className="btn btn-primary" onClick={() => setDialog({ kind: 'history' })} disabled={!range}>
            <Download size={18} aria-hidden="true" />
            Download data
          </button>
        </div>
      </section>

      {/* Chart */}
      <section className={`card chart-card${pending ? ' is-pending' : ''}`} aria-label="Price chart" aria-busy={pending}>
        {pending && <div className="card-progress" aria-hidden="true" />}
        {history.length === 0 ? (
          <div className="empty">No price history is available for this symbol.</div>
        ) : (
          <>
            <div className="chart-toolbar">
              <div className="segmented" role="group" aria-label="Time period">
                {PRESETS.map((p) => (
                  <button key={p.id} title={p.title} aria-pressed={preset === p.id} onClick={() => choosePreset(p.id)}>
                    {p.label}
                  </button>
                ))}
                <button
                  aria-pressed={preset === 'CUSTOM'}
                  onClick={() => setShowCustom((v) => !v)}
                  title="Pick your own dates"
                  aria-label="Pick your own dates"
                >
                  <CalendarRange size={16} style={{ verticalAlign: '-3px' }} aria-hidden="true" />
                  <span className="dates-label"> Dates</span>
                </button>
              </div>
              <div className="segmented" role="group" aria-label="Chart style">
                <button aria-pressed={mode === 'line'} onClick={() => chooseMode('line')}>
                  Line
                </button>
                <button aria-pressed={mode === 'candle'} onClick={() => chooseMode('candle')}>
                  Candles
                </button>
              </div>
            </div>

            {showCustom && range && (
              <div className="chart-summary" style={{ paddingBottom: 8 }}>
                <div className="custom-range">
                  <input
                    className="input"
                    type="date"
                    aria-label="From"
                    value={range.start}
                    min={minDate}
                    max={range.end}
                    onChange={(e) => e.target.value && setCustomDate('start', e.target.value)}
                  />
                  <span>to</span>
                  <input
                    className="input"
                    type="date"
                    aria-label="To"
                    value={range.end}
                    min={range.start}
                    max={lastDate}
                    onChange={(e) => e.target.value && setCustomDate('end', e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="chart-summary">
              {pending && <span className="muted">Loading older prices…</span>}
              {!pending && periodChange != null && (
                <span className={`change ${periodDir}`} style={{ fontSize: '0.95rem' }}>
                  <ChangeIcon dir={periodDir} size={16} />
                  <span className="num">
                    {formatSigned(periodChange, currency, lastClose)} ({formatPercent(periodPct)})
                  </span>
                </span>
              )}
              <span>
                {preset === 'CUSTOM' ? 'Custom range' : presetTitle(preset)}
                {!pending && ` · ${formatDate(range?.start)} – ${formatDate(range?.end)}`}
              </span>
            </div>

            <PriceChart
              rows={rows}
              mode={mode}
              showVolume={showVolume}
              showSMA={showSMA}
              theme={theme}
              currency={currency}
              baseline={firstClose}
              resetToken={resetToken}
            />

            <div className="chart-footer">
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="toggle" aria-pressed={showVolume} onClick={() => setShowVolume((v) => !v)}>
                  <span className="swatch" style={{ background: 'var(--chart-volume)', height: 8 }} />
                  Volume
                </button>
                <button
                  className="toggle"
                  aria-pressed={showSMA}
                  onClick={() => setShowSMA((v) => !v)}
                  title="Average closing price of the last 50 trading days"
                >
                  <span className="swatch" style={{ background: 'var(--chart-sma)' }} />
                  50-day average
                </button>
                {onCompare && (
                  <button className="toggle" onClick={onCompare} title="See how it moved next to other stocks">
                    <GitCompareArrows size={15} aria-hidden="true" />
                    Compare
                  </button>
                )}
              </div>
              <span className="muted chart-hint" style={{ fontSize: '0.8rem' }}>
                Drag to move · drag the dates to zoom · click a period to reset
              </span>
            </div>
          </>
        )}
      </section>

      {/* Key numbers */}
      <section className="card" aria-label="Key numbers">
        <div className="stats-grid">
          <Stat label="Previous close" help={HELP.prevClose} value={formatPrice(info.previousClose, currency)} />
          <Stat label="Open" help={HELP.open} value={formatPrice(info.regularMarketOpen, currency)} />
          <RangeStat
            label="Day range"
            help={HELP.dayRange}
            low={info.regularMarketDayLow}
            high={info.regularMarketDayHigh}
            value={price}
            currency={currency}
          />
          <RangeStat
            label="52-week range"
            help={HELP.yearRange}
            low={info.fiftyTwoWeekLow}
            high={info.fiftyTwoWeekHigh}
            value={price}
            currency={currency}
          />
          <Stat label="Volume" help={HELP.volume} value={<span title={formatInteger(info.volume)}>{formatCompact(info.volume)}</span>} />
          <Stat
            label="Market cap"
            help={HELP.marketCap}
            value={isNum(info.marketCap) ? `${currency} ${formatCompact(info.marketCap)}` : '—'}
          />
          {isNum(info.trailingPE) && <Stat label="P/E ratio" help={HELP.pe} value={formatPrice(info.trailingPE)} />}
          {isNum(info.trailingEps) && <Stat label="EPS" help={HELP.eps} value={formatPrice(info.trailingEps, currency)} />}
          {isNum(info.dividendYield) && (
            <Stat label="Dividend yield" help={HELP.dividend} value={formatPercent(info.dividendYield, { signed: false })} />
          )}
          {isNum(info.targetMeanPrice) && (
            <Stat label="1-year target" help={HELP.target} value={formatPrice(info.targetMeanPrice, currency)} />
          )}
          <Stat label="Industry" plain value={<span style={{ fontSize: '0.95rem' }}>{info.industry || info.sector || '—'}</span>} />
          <Stat
            label="Data available since"
            help={HELP.since}
            plain
            value={
              fullHistory === 'pending' ? <span className="skeleton skeleton-inline" aria-label="Loading" /> : formatDate(firstDate)
            }
          />
        </div>
      </section>

      {/* About */}
      {summary && (
        <section className="card card-pad about">
          <h2 className="section-title" style={{ marginBottom: 8 }}>
            About {info.name}
          </h2>
          <p>
            {aboutOpen || !longSummary ? summary : `${summary.slice(0, 320).trimEnd()}… `}
            {longSummary && (
              <button className="link-btn" onClick={() => setAboutOpen((v) => !v)} aria-expanded={aboutOpen}>
                {aboutOpen ? ' Show less' : 'Read more'}
              </button>
            )}
          </p>
        </section>
      )}

      {/* Detail tabs */}
      <section className="card">
        <div className="tabs" role="tablist" aria-label="Details">
          <button role="tab" className="tab" aria-selected={tab === 'history'} onClick={() => setTab('history')}>
            Price history
          </button>
          {hasOptions && (
            <button role="tab" className="tab" aria-selected={tab === 'options'} onClick={() => setTab('options')}>
              Options
            </button>
          )}
        </div>
        <div className="tab-body" role="tabpanel">
          {tab === 'history' ? (
            <>
              <div className="tab-toolbar">
                <span className="muted" style={{ fontSize: '0.9rem' }}>
                  Daily prices for {formatDate(range?.start)} – {formatDate(range?.end)}. Change the period on the
                  chart above.
                </span>
                <button className="btn" onClick={() => setDialog({ kind: 'history' })} disabled={!range}>
                  <Download size={18} aria-hidden="true" />
                  Download
                </button>
              </div>
              <HistoryTable key={`${range?.start}-${range?.end}`} rows={rows} currency={currency} />
            </>
          ) : (
            <OptionsPanel
              key={info.ticker}
              ticker={info.ticker}
              expiries={info.options}
              currency={currency}
              onDownload={(expiry) => setDialog({ kind: 'options', expiry })}
            />
          )}
        </div>
      </section>

      {dialog && (
        <DownloadDialog
          open
          kind={dialog.kind}
          expiry={dialog.expiry}
          ticker={info.ticker}
          range={range}
          bounds={{ start: minDate, end: lastDate }}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
