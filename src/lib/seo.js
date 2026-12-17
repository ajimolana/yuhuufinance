// Page addresses, titles and descriptions. Shared by the app (App.jsx) and the build step that
// pre-renders popular stock pages (scripts/prerender.mjs), so both always say the same thing.

export const SITE_URL = 'https://yuhuufinance.vercel.app';
export const SITE_NAME = 'YuhuuFinance';
export const DEFAULT_TITLE = 'YuhuuFinance · Download any stock’s history to Excel or CSV';
export const DEFAULT_DESCRIPTION =
  'Download price history for IDX and global stocks to Excel or CSV, for any date range. Prices and charts from Yahoo Finance.';

/**
 * /stock/BBCA.JK/, /stock/%5EJKSE/, /stock/IDR=X/ ("=" is fine in a path, so it stays readable).
 * The trailing slash matters: the pre-rendered page is dist/stock/BBCA.JK/index.html, and static
 * servers treat "BBCA.JK" without a slash as a file with a ".JK" extension, so they miss it.
 */
export function stockPath(ticker) {
  return `/stock/${encodeURIComponent(ticker).replace(/%3D/g, '=')}/`;
}

/** The ticker in a /stock/... path, or null. */
export function tickerFromPath(pathname) {
  const m = pathname.match(/^\/stock\/([^/]+)\/?$/);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]).toUpperCase();
  } catch {
    return null;
  }
}

export function stockTitle(ticker, name) {
  const who = name ? `${name} (${ticker})` : ticker;
  return `${who} historical prices: download to Excel or CSV · ${SITE_NAME}`;
}

export function stockDescription(ticker, name) {
  const who = name ? `${name} (${ticker})` : ticker;
  return `Download ${who} daily price history to Excel or CSV for any date range, with a chart and key numbers. Data from Yahoo Finance.`;
}
