// Number and date formatting shared across the app.

export function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

// Two decimals like Yahoo Finance (also for IDR); four for prices under 1.
export function decimalsFor(currency, value) {
  if (isNum(value) && Math.abs(value) < 1) return 4;
  return 2;
}

export function formatPrice(value, currency) {
  if (!isNum(value)) return '—';
  const d = decimalsFor(currency, value);
  return value.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function formatMoney(value, currency) {
  if (!isNum(value)) return '—';
  return currency ? `${currency} ${formatPrice(value, currency)}` : formatPrice(value, currency);
}

export function formatCompact(value) {
  if (!isNum(value)) return '—';
  return value.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 2 });
}

export function formatInteger(value) {
  if (!isNum(value)) return '—';
  return Math.round(value).toLocaleString('en-US');
}

export function formatPercent(value, { signed = true } = {}) {
  if (!isNum(value)) return '—';
  const s = Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (!signed) return `${s}%`;
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${s}%`;
}

/**
 * "+1.25" / "−0.27". Decimals follow the price the change belongs to (ref), so a 0.27 move on a
 * 94.85 stock reads "+0.27", while a coin priced 0.0123 still gets 4 decimals.
 */
export function formatSigned(value, currency, ref = value) {
  if (!isNum(value)) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  const d = decimalsFor(currency, isNum(ref) ? ref : value);
  return `${sign}${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}

export function direction(value) {
  if (!isNum(value) || value === 0) return 'flat';
  return value > 0 ? 'up' : 'down';
}

const DATE_FMT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** "2026-12-01" -> "1 Dec 2026" */
export function formatDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return DATE_FMT.format(new Date(y, m - 1, d));
}

/** Yahoo-style freshness line: "As of 9:13 AM GMT+7. Market open." or "At close: 4:00 PM EST." */
export function marketStatusText(info) {
  if (!isNum(info.marketTime)) return '';
  const when = new Date(info.marketTime * 1000);
  const tz = info.exchangeTimezone || undefined;
  const dayOf = (d) => d.toLocaleDateString('en-US', { timeZone: tz });
  let time;
  try {
    time = when.toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    if (dayOf(when) !== dayOf(new Date())) {
      time = `${when.toLocaleDateString('en-US', { timeZone: tz, month: 'short', day: 'numeric' })}, ${time}`;
    }
  } catch {
    return '';
  }
  const state = info.marketState || '';
  if (state === 'REGULAR') return `As of ${time}. Market open.`;
  if (state.startsWith('PRE') && state !== 'PREPRE') return `As of ${time}. Pre-market.`;
  return `At close: ${time}.`;
}

/** Compact signed percentage for chart axes: "+12.3%", "−4.0%". */
export function formatPct(v) {
  if (!isNum(v)) return '—';
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${s}%`;
}
