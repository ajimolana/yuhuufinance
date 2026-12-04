import { useCallback, useEffect, useState } from 'react';

// Stocks the person keeps an eye on, stored on this device only: [{ symbol, name, currency }].
const KEY = 'yuhuu_watchlist';
const MAX = 30;

function read() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter((w) => w?.symbol) : [];
  } catch {
    return [];
  }
}

export function useWatchlist() {
  const [list, setList] = useState(read);

  // Another tab changed it: follow along.
  useEffect(() => {
    const onStorage = (e) => e.key === KEY && setList(read());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const save = (next) => {
    localStorage.setItem(KEY, JSON.stringify(next));
    return next;
  };

  const has = useCallback((symbol) => list.some((w) => w.symbol === symbol), [list]);

  const toggle = useCallback((item) => {
    setList((prev) =>
      save(
        prev.some((w) => w.symbol === item.symbol)
          ? prev.filter((w) => w.symbol !== item.symbol)
          : [{ symbol: item.symbol, name: item.name, currency: item.currency }, ...prev].slice(0, MAX),
      ),
    );
  }, []);

  return { list, has, toggle };
}
