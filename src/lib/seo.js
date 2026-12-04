// Stock page addresses.

/** /stock/BBCA.JK/, /stock/%5EJKSE/, /stock/IDR=X/ ("=" is fine in a path, so it stays readable). */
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
