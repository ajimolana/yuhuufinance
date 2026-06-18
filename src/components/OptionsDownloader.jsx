import React, { useState } from 'react';
import { Download, Calendar, FileSpreadsheet, FileText, AlertCircle, RefreshCw } from 'lucide-react';
import ConfirmationModal from './ConfirmationModal';

export default function OptionsDownloader({ ticker, optionsDates }) {
  const [selectedDate, setSelectedDate] = useState(() => {
    const cached = sessionStorage.getItem(`yummy_opt_date_${ticker}`);
    if (cached && optionsDates && optionsDates.includes(cached)) return cached;
    return optionsDates && optionsDates.length > 0 ? optionsDates[0] : '';
  });
  const [format, setFormat] = useState(() => sessionStorage.getItem('yummy_opt_format') || 'excel');
  const [downloadType, setDownloadType] = useState(() => sessionStorage.getItem('yummy_opt_type') || 'both');
  const [isDownloading, setIsDownloading] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [showModal, setShowModal] = useState(false);
  
  const [optionsData, setOptionsData] = useState(null);

  React.useEffect(() => {
    if (selectedDate) sessionStorage.setItem(`yummy_opt_date_${ticker}`, selectedDate);
  }, [selectedDate, ticker]);

  React.useEffect(() => {
    sessionStorage.setItem('yummy_opt_format', format);
  }, [format]);

  React.useEffect(() => {
    sessionStorage.setItem('yummy_opt_type', downloadType);
  }, [downloadType]);

  const fetchOptionsData = async (forceFetch = false) => {
    if (!ticker || !selectedDate) return;
    setIsFetching(true);
    
    const cacheKey = `yummy_options_${ticker}_${selectedDate}`;
    if (!forceFetch) {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        setOptionsData(JSON.parse(cached));
        setIsFetching(false);
        return;
      }
    }
    
    try {
      const qs = new URLSearchParams({ ticker, date: selectedDate });
      const res = await fetch(`/api/options_data?${qs}`);
      if (!res.ok) throw new Error("Failed to fetch options data");
      const data = await res.json();
      setOptionsData(data);
      sessionStorage.setItem(cacheKey, JSON.stringify(data));
    } catch (e) {
      alert("Error fetching options data: " + e.message);
    } finally {
      setIsFetching(false);
    }
  };

  React.useEffect(() => {
    if (ticker && selectedDate) {
      const cacheKey = `yummy_options_${ticker}_${selectedDate}`;
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        setOptionsData(JSON.parse(cached));
      } else {
        setOptionsData(null);
      }
    }
  }, [ticker, selectedDate]);

  const executeDownload = async () => {
    setShowModal(false);
    if (!ticker || !selectedDate) return;
    setIsDownloading(true);
    
    try {
      const qs = new URLSearchParams({
        ticker,
        date: selectedDate,
        format,
        type: downloadType
      });
      
      const res = await fetch(`/api/options_download?${qs}`);
      
      if (!res.ok) {
        throw new Error("Failed to download options data");
      }
      
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      
      let filenameType = 'options';
      if (downloadType === 'calls') filenameType = 'calls';
      if (downloadType === 'puts') filenameType = 'puts';
      
      a.download = `${ticker}_${filenameType}_${selectedDate}.${format === 'excel' ? 'xlsx' : 'csv'}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
    } catch (e) {
      alert("Error downloading options: " + e.message);
    } finally {
      setIsDownloading(false);
    }
  };

  if (!optionsDates || optionsDates.length === 0) {
    return (
      <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
        <AlertCircle size={32} style={{ margin: '0 auto 1rem', opacity: 0.5 }} />
        <h3>No Options Data</h3>
        <p>There are no options expiration dates available for {ticker}.</p>
      </div>
    );
  }

  const renderTable = (data, title) => {
    if (!data || data.length === 0) return null;
    return (
      <div style={{ marginTop: '2rem' }}>
        <h4 style={{ color: '#f8fafc', marginBottom: '1rem', paddingLeft: '1rem', fontSize: '1.2rem' }}>{title}</h4>
        <div className="table-container" style={{ maxHeight: '400px', overflowY: 'auto' }}>
          <table>
            <thead style={{ position: 'sticky', top: 0, background: '#0f172a', zIndex: 1 }}>
              <tr>
                <th>Strike</th>
                <th>Last Price</th>
                <th>Bid</th>
                <th>Ask</th>
                <th>Change</th>
                <th>Volume</th>
                <th>Open Interest</th>
                <th>Implied Volatility</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row, i) => (
                <tr key={i}>
                  <td>{row.strike?.toFixed(2) || '-'}</td>
                  <td>{row.lastPrice?.toFixed(2) || '-'}</td>
                  <td>{row.bid?.toFixed(2) || '-'}</td>
                  <td>{row.ask?.toFixed(2) || '-'}</td>
                  <td style={{ color: row.change > 0 ? '#10b981' : row.change < 0 ? '#ef4444' : 'inherit' }}>
                    {row.change > 0 ? '+' : ''}{row.change?.toFixed(2) || '-'}
                  </td>
                  <td>{row.volume?.toLocaleString() || '-'}</td>
                  <td>{row.openInterest?.toLocaleString() || '-'}</td>
                  <td>{row.impliedVolatility ? (row.impliedVolatility * 100).toFixed(2) + '%' : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  let periodDesc = `Expiration: ${selectedDate}`;
  if (downloadType === 'calls') periodDesc += ' (Calls Only)';
  if (downloadType === 'puts') periodDesc += ' (Puts Only)';

  return (
    <>
    <div className="glass-panel" style={{ padding: '2rem' }}>
      <h3 style={{ margin: '0 0 1.5rem 0', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <Calendar size={24} style={{ color: '#8b5cf6' }} />
        Options Chain Data
      </h3>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ flex: '1', minWidth: '200px' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', color: '#94a3b8', fontSize: '0.9rem' }}>
              Select Expiration Date
            </label>
            <select 
              className="input-field"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                e.target.blur();
              }}
              onMouseDown={(e) => {
                if (document.activeElement === e.target) {
                  e.target.blur();
                  e.preventDefault();
                }
              }}
              style={{ width: '100%', padding: '0.75rem' }}
            >
              {optionsDates.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button 
              className="btn btn-secondary" 
              onClick={fetchOptionsData}
              disabled={isFetching || !selectedDate}
              style={{ padding: '0.75rem 1.5rem', height: '44px', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              {isFetching ? <RefreshCw size={18} className="spinner" /> : <RefreshCw size={18} />}
              Fetch Data
            </button>
          </div>
        </div>

        {optionsData && (
          <div style={{ borderTop: '1px solid var(--panel-border)', paddingTop: '1.5rem', marginTop: '0.5rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end', backgroundColor: 'rgba(255,255,255,0.02)', padding: '1rem', borderRadius: '8px' }}>
              <div style={{ flex: '1', minWidth: '150px' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: '#94a3b8', fontSize: '0.9rem' }}>
                  Data Included
                </label>
                <select 
                  className="input-field"
                  value={downloadType}
                  onChange={(e) => {
                    setDownloadType(e.target.value);
                    e.target.blur();
                  }}
                  onMouseDown={(e) => {
                    if (document.activeElement === e.target) {
                      e.target.blur();
                      e.preventDefault();
                    }
                  }}
                  style={{ width: '100%', padding: '0.6rem' }}
                >
                  <option value="both">Calls & Puts (Both)</option>
                  <option value="calls">Calls Only</option>
                  <option value="puts">Puts Only</option>
                </select>
              </div>

              <div style={{ flex: '1', minWidth: '150px' }}>
                <label style={{ display: 'block', marginBottom: '0.5rem', color: '#94a3b8', fontSize: '0.9rem' }}>
                  Format
                </label>
                <select 
                  className="input-field"
                  value={format}
                  onChange={(e) => {
                    setFormat(e.target.value);
                    e.target.blur();
                  }}
                  onMouseDown={(e) => {
                    if (document.activeElement === e.target) {
                      e.target.blur();
                      e.preventDefault();
                    }
                  }}
                  style={{ width: '100%', padding: '0.6rem' }}
                >
                  <option value="excel">Excel (.xlsx)</option>
                  <option value="csv">CSV</option>
                </select>
              </div>

              <button 
                className="btn" 
                onClick={() => setShowModal(true)} 
                disabled={isDownloading || !selectedDate}
                style={{ 
                  padding: '0.6rem 1.5rem', 
                  fontSize: '0.95rem', 
                  fontWeight: 600, 
                  display: 'flex', 
                  gap: '0.5rem', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  boxShadow: '0 4px 14px 0 rgba(16, 185, 129, 0.39)',
                  height: '42px'
                }}
              >
                <Download size={18} />
                {isDownloading ? 'Extracting...' : 'Download Export'}
              </button>
            </div>
            
            {format === 'excel' && downloadType === 'both' && (
              <p style={{ margin: '0.5rem 0 0 0', color: '#94a3b8', fontSize: '0.8rem', textAlign: 'right' }}>
                * Excel format contains two separate sheets: one for Calls and one for Puts.
              </p>
            )}

            {(downloadType === 'both' || downloadType === 'calls') && renderTable(optionsData.calls, "Calls")}
            {(downloadType === 'both' || downloadType === 'puts') && renderTable(optionsData.puts, "Puts")}
          </div>
        )}
      </div>
    </div>
    <ConfirmationModal 
      isOpen={showModal}
      onConfirm={executeDownload}
      onCancel={() => setShowModal(false)}
      details={{
        ticker,
        dataType: 'Options Chain',
        period: periodDesc,
        format: format === 'excel' ? 'Excel (.xlsx)' : 'CSV'
      }}
    />
    </>
  );
}
