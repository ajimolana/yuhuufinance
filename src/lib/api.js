// Talking to the FastAPI backend, plus parsing what people type into search.

const memoryCache = new Map();

async function getJson(url) {
  let res;
  try {
    res = await fetch(url);
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  if (!res.ok) {
    // 502–504 with no JSON body means the backend (or Yahoo) is down, not a bad ticker.
    let message =
      res.status >= 502 && res.status <= 504
        ? "Can't reach the data server right now. Try again in a minute."
        : `Something went wrong (error ${res.status}).`;
    try {
      const body = await res.json();
      if (body?.detail) message = typeof body.detail === 'string' ? body.detail : message;
    } catch {
      /* keep the generic message */
    }
    throw new Error(message);
  }
  return res.json();
}

async function cached(key, loader) {
  if (memoryCache.has(key)) return memoryCache.get(key);
  const value = await loader();
  memoryCache.set(key, value);
  return value;
}

export function clearCache(ticker) {
  for (const key of memoryCache.keys()) {
    if (key.includes(`:${ticker}`)) memoryCache.delete(key);
  }
}

export function loadStock(ticker) {
  const t = encodeURIComponent(ticker);
  return cached(`stock:${ticker}`, async () => {
    const [info, history] = await Promise.all([
      getJson(`/api/info/${t}`),
      getJson(`/api/data?ticker=${t}&period=max`),
    ]);
    return { info, history: history.data ?? [] };
  });
}

export function loadOptions(ticker, date) {
  const qs = new URLSearchParams({ ticker, date });
  return cached(`options:${ticker}:${date}`, () => getJson(`/api/options_data?${qs}`));
}

export async function searchSymbols(query, signal) {
  const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal });
  if (!res.ok) return [];
  const body = await res.json();
  return body.results ?? [];
}

/** Download a file from the API and save it with the server's filename. */
export async function downloadFile(path, params) {
  const res = await fetch(`${path}?${new URLSearchParams(params)}`);
  if (!res.ok) {
    let message = 'Download failed. Please try again.';
    try {
      const body = await res.json();
      if (body?.detail) message = body.detail;
    } catch {
      /* keep generic */
    }
    throw new Error(message);
  }
  const disposition = res.headers.get('Content-Disposition') || '';
  const filename = disposition.match(/filename="([^"]+)"/)?.[1] || 'download';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Accepts "aapl", "BBCA.JK", or a pasted Yahoo Finance link and returns
 * { ticker, start, end, wantsOptions }.
 */
export function parseSearchInput(raw) {
  const input = raw.trim();
  const result = { ticker: input, start: null, end: null, wantsOptions: false };

  if (input.includes('finance.yahoo.com')) {
    try {
      const url = new URL(input.startsWith('http') ? input : `https://${input}`);
      const quote = url.pathname.match(/quote\/([^/?]+)/);
      if (quote) result.ticker = decodeURIComponent(quote[1]);
      const p1 = url.searchParams.get('period1');
      const p2 = url.searchParams.get('period2');
      if (p1 && p2) {
        result.start = new Date(Number(p1) * 1000).toISOString().slice(0, 10);
        result.end = new Date(Number(p2) * 1000).toISOString().slice(0, 10);
      }
      result.wantsOptions = url.pathname.includes('/options');
    } catch {
      const quote = input.match(/quote\/([^/?]+)/);
      if (quote) result.ticker = decodeURIComponent(quote[1]);
    }
  } else if (input.includes('/')) {
    result.ticker = input.split('/')[0];
  }

  result.ticker = result.ticker.trim().toUpperCase();
  return result;
}

const TYPE_LABEL = {
  EQUITY: 'Stock',
  ETF: 'ETF',
  INDEX: 'Index',
  MUTUALFUND: 'Fund',
  CURRENCY: 'Currency',
  CRYPTOCURRENCY: 'Crypto',
};

export function typeLabel(type) {
  return TYPE_LABEL[type] || type || '';
}
