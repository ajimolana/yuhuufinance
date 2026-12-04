import { useEffect, useId, useRef, useState } from 'react';
import { Search, X, CornerDownLeft } from 'lucide-react';
import { prefetchStock, searchSymbols, typeLabel } from '../lib/api';

/**
 * Search field with as-you-type suggestions.
 * - Picking a suggestion calls onPick(symbol, { name }).
 * - Hovering or arrowing onto a suggestion starts loading it, so it often opens instantly.
 * - Pressing Enter without picking one calls onSubmit(text), which shows a results page.
 */
export default function SearchBox({ onPick, onSubmit, large = false, autoFocus = false, placeholder }) {
  const [text, setText] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef(null);
  const listId = useId();

  const query = text.trim();
  const isLink = query.includes('finance.yahoo.com');

  useEffect(() => {
    if (query.length < 1 || isLink) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const found = await searchSymbols(query, controller.signal);
        setResults(found);
        setActive(-1);
      } catch {
        /* aborted or offline: keep previous suggestions */
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isLink]);

  const visible = query.length > 0 && !isLink ? results : [];

  // Hover intent: if the highlight rests on a suggestion for a moment, fetch it ahead of the click.
  const activeSymbol = visible[active]?.symbol;
  useEffect(() => {
    if (!activeSymbol) return undefined;
    const t = setTimeout(() => prefetchStock(activeSymbol), 120);
    return () => clearTimeout(t);
  }, [activeSymbol]);
  // The extra last row is "See all results for …"
  const rowCount = visible.length + (query ? 1 : 0);

  const finish = () => {
    setOpen(false);
    setActive(-1);
    setText('');
    setResults([]);
    inputRef.current?.blur();
  };

  const pick = (item) => {
    finish();
    onPick(item.symbol, { name: item.name });
  };

  const submit = () => {
    if (!query) return;
    finish();
    onSubmit(query);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (rowCount ? (i + 1) % rowCount : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (rowCount ? (i <= 0 ? rowCount - 1 : i - 1) : -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active >= 0 && active < visible.length) pick(visible[active]);
      else submit();
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    }
  };

  const showList = open && query.length > 0;

  return (
    <div className={`searchbox ${large ? 'searchbox-large' : ''}`}>
      <form
        role="search"
        className="searchbox-field"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Search size={large ? 22 : 18} aria-hidden="true" />
        <label htmlFor={`${listId}-input`} className="sr-only">
          Search for a stock
        </label>
        <input
          id={`${listId}-input`}
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-opt-${active}` : undefined}
          autoComplete="off"
          spellCheck="false"
          autoFocus={autoFocus}
          placeholder={placeholder || 'Search a company or code, e.g. Mandiri, BBCA, Apple'}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            if (!e.target.value.trim()) setResults([]);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKeyDown}
        />
        {loading && <span className="spinner spinner-late" style={{ color: 'var(--text-3)' }} aria-hidden="true" />}
        {text && (
          <button
            type="button"
            className="icon-btn"
            aria-label="Clear search"
            onClick={() => {
              setText('');
              setResults([]);
              inputRef.current?.focus();
            }}
          >
            <X size={18} />
          </button>
        )}
      </form>

      {showList && (
        <ul className="suggestions" id={listId} role="listbox" aria-label="Suggestions">
          {isLink && <li className="suggestion-hint">Press Enter to open this Yahoo Finance link</li>}
          {visible.map((r, i) => (
            <li
              key={r.symbol}
              id={`${listId}-opt-${i}`}
              role="option"
              aria-selected={active === i}
              className="suggestion"
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(r)}
            >
              <span className="suggestion-symbol">{r.symbol}</span>
              <span className="suggestion-name">{r.name}</span>
              <span className="suggestion-meta">
                {typeLabel(r.type)} · {r.exchange}
              </span>
            </li>
          ))}
          {!isLink && (
            <li
              id={`${listId}-opt-${visible.length}`}
              role="option"
              aria-selected={active === visible.length}
              className="suggestion suggestion-footer"
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(visible.length)}
              onClick={submit}
            >
              <Search size={16} aria-hidden="true" />
              <span style={{ flex: 1 }}>See all results for “{query}”</span>
              <CornerDownLeft size={14} aria-hidden="true" />
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
