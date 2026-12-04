import { useEffect, useState } from 'react';
import { loadQuotes } from './api';

const REFRESH_MS = 60_000;

/**
 * Quotes for a list of symbols, refreshed every minute while the tab is visible.
 * Old numbers stay on screen while new ones load, so nothing flickers.
 */
export function useQuotes(symbols) {
  const key = symbols.join(',');
  const [state, setState] = useState({ key: null, data: null, error: false });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!key) return undefined;
    let off = false;
    loadQuotes(key.split(','))
      .then((data) => !off && setState({ key, data, error: false }))
      .catch(() => !off && setState((s) => ({ key, data: s.key === key ? s.data : null, error: true })));
    return () => {
      off = true;
    };
  }, [key, tick]);

  useEffect(() => {
    const id = setInterval(() => document.visibilityState === 'visible' && setTick((n) => n + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  const current = state.key === key;
  return {
    data: current ? state.data : null,
    error: current && state.error && !state.data,
    loading: !current,
    retry: () => setTick((n) => n + 1),
  };
}
