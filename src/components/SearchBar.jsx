import React from 'react';
import { Download, Search, FileSpreadsheet, RefreshCw, X } from 'lucide-react';

export default function SearchBar({ onSearch, onDownload, isLoading, currentTicker }) {
  const [ticker, setTicker] = React.useState('');

  React.useEffect(() => {
    if (currentTicker) {
      setTicker(currentTicker);
    }
  }, [currentTicker]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (ticker.trim()) {
      onSearch(ticker.trim().toUpperCase());
    }
  };

  return (
    <div className="glass-panel search-container">
      <div>
        <h2 style={{ marginBottom: '0.5rem', color: '#f8fafc' }}>Search & Download Data</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          Enter a ticker symbol (e.g. AAPL, TSLA) or <strong>paste an entire Yahoo Finance link</strong> to fetch real-time and historical data.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="search-form">
        <div className="input-group search-input-wrapper" style={{ position: 'relative' }}>
          <label className="input-label" htmlFor="ticker">Ticker Symbol or URL</label>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input
              id="ticker"
              type="text"
              className="input-field"
              placeholder="e.g. AAPL or https://finance.yahoo.com/quote/AAPL"
              value={ticker}
              onChange={(e) => setTicker(e.target.value)}
              required
              autoComplete="off"
              style={{ width: '100%', paddingRight: ticker ? '2.5rem' : '1.25rem' }}
            />
            {ticker && (
              <button
                type="button"
                onClick={() => setTicker('')}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  opacity: 0.5,
                  transition: 'opacity 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0
                }}
                onMouseOver={(e) => e.currentTarget.style.opacity = 1}
                onMouseOut={(e) => e.currentTarget.style.opacity = 0.5}
                title="Clear input"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
        <button type="submit" className="btn btn-primary" disabled={isLoading || !ticker.trim()}>
          {isLoading ? (
            <span className="spinner"></span>
          ) : currentTicker && ticker.trim().toUpperCase() === currentTicker.toUpperCase() ? (
            <>
              <RefreshCw size={18} />
              Refresh
            </>
          ) : (
            <>
              <Search size={18} />
              Fetch Data
            </>
          )}
        </button>
      </form>

      {/* Prominent Download Area - ONLY shown if we have a current ticker loaded */}
      {currentTicker && (
        <div className="download-actions">
          <button 
            className="btn btn-success" 
            onClick={() => onDownload('excel')}
            style={{ flex: 1, padding: '1rem', fontSize: '1.1rem' }}
          >
            <FileSpreadsheet size={22} />
            Download Excel
          </button>
          <button 
            className="btn btn-secondary" 
            onClick={() => onDownload('csv')}
            style={{ flex: 1, padding: '1rem', fontSize: '1.1rem' }}
          >
            <Download size={22} />
            Download CSV
          </button>
        </div>
      )}
    </div>
  );
}
