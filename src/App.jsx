import React, { useState, useMemo, useEffect } from 'react';
import SearchBar from './components/SearchBar';
import PriceChart from './components/PriceChart';
import DataTable from './components/DataTable';
import DataFilter from './components/DataFilter';
import OptionsDownloader from './components/OptionsDownloader';
import ConfirmationModal from './components/ConfirmationModal';
import RecentSearches from './components/RecentSearches';
import { parseISO, startOfDay, endOfDay } from 'date-fns';

function App() {
  const [currentTicker, setCurrentTicker] = useState('');
  const [info, setInfo] = useState(null);
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Tab State
  const [activeTab, setActiveTab] = useState(() => sessionStorage.getItem('yummy_activeTab') || 'chart');
  
  useEffect(() => {
    sessionStorage.setItem('yummy_activeTab', activeTab);
  }, [activeTab]);
  const [isOverviewExpanded, setIsOverviewExpanded] = useState(false);

  // Date Range State
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [downloadModal, setDownloadModal] = useState({ isOpen: false, format: null });
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      const saved = localStorage.getItem('yummyFinance_recentSearches');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const handleSearch = async (rawInput) => {
    setIsLoading(true);
    setError('');
    setIsOverviewExpanded(false);
    
    let targetTicker = rawInput.trim();
    let targetStart = null;
    let targetEnd = null;

    if (targetTicker.includes('finance.yahoo.com/quote/')) {
      try {
        const urlStr = rawInput.startsWith('http') ? rawInput : `https://${rawInput}`;
        const url = new URL(urlStr);
        
        const p1 = url.searchParams.get('period1');
        const p2 = url.searchParams.get('period2');
        if (p1 && p2) {
          targetStart = new Date(parseInt(p1) * 1000).toISOString().split('T')[0];
          targetEnd = new Date(parseInt(p2) * 1000).toISOString().split('T')[0];
        }

        const quoteMatch = url.pathname.match(/quote\/([^\/\?]+)/);
        if (quoteMatch) {
          targetTicker = decodeURIComponent(quoteMatch[1]).trim();
        }
        if (url.pathname.includes('/options')) {
          setActiveTab('options');
        }
      } catch (e) {
        const quoteMatch = rawInput.match(/quote\/([^\/\?]+)/);
        if (quoteMatch) {
          targetTicker = decodeURIComponent(quoteMatch[1]).trim();
        }
      }
    } else if (targetTicker.includes('/')) {
      targetTicker = targetTicker.split('/')[0].trim();
    }
    
    targetTicker = targetTicker.toUpperCase();
    const cacheKeyInfo = `yummy_info_${targetTicker}`;
    const cacheKeyData = `yummy_data_${targetTicker}`;
    
    try {
      const encodedTicker = encodeURIComponent(targetTicker);
      let infoPayload, dataPayload;
      
      const cachedInfo = sessionStorage.getItem(cacheKeyInfo);
      const cachedData = sessionStorage.getItem(cacheKeyData);
      
      if (cachedInfo && cachedData) {
        infoPayload = JSON.parse(cachedInfo);
        dataPayload = { data: JSON.parse(cachedData) };
      } else {
        const [infoRes, dataRes] = await Promise.all([
          fetch(`/api/info/${encodedTicker}`),
          fetch(`/api/data?ticker=${encodedTicker}&period=max`)
        ]);

        if (!infoRes.ok) throw new Error(await infoRes.text());
        if (!dataRes.ok) throw new Error(await dataRes.text());

        infoPayload = await infoRes.json();
        dataPayload = await dataRes.json();
        
        sessionStorage.setItem(cacheKeyInfo, JSON.stringify(infoPayload));
        sessionStorage.setItem(cacheKeyData, JSON.stringify(dataPayload.data));
      }

      setInfo(infoPayload);
      setData(dataPayload.data);
      setCurrentTicker(targetTicker);
      
      setRecentSearches(prev => {
        const updated = [targetTicker, ...prev.filter(t => t !== targetTicker)].slice(0, 5);
        localStorage.setItem('yummyFinance_recentSearches', JSON.stringify(updated));
        return updated;
      });
      
      const newUrl = new URL(window.location);
      newUrl.searchParams.set('ticker', targetTicker);
      window.history.pushState({}, '', newUrl);
      
      if (dataPayload.data.length > 0) {
        if (targetStart && targetEnd) {
          setStartDate(targetStart);
          setEndDate(targetEnd);
        } else {
          const lastItem = dataPayload.data[dataPayload.data.length - 1];
          const firstItem = dataPayload.data[0];
          setEndDate((lastItem.Date || lastItem.Datetime).split(' ')[0]);
          setStartDate((firstItem.Date || firstItem.Datetime).split(' ')[0]);
        }
      }
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to fetch data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlTicker = params.get('ticker');
    if (urlTicker && !currentTicker) {
      handleSearch(urlTicker);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setDateRange = (start, end) => {
    setStartDate(start);
    setEndDate(end);
  };

  const filteredData = useMemo(() => {
    if (!startDate || !endDate || data.length === 0) return data;
    
    const start = startOfDay(parseISO(startDate)).getTime();
    const end = endOfDay(parseISO(endDate)).getTime();
    
    return data.filter(item => {
      const itemTime = new Date(item.Date || item.Datetime).getTime();
      return itemTime >= start && itemTime <= end;
    });
  }, [data, startDate, endDate]);

  const handleDownloadRequest = (format) => {
    if (!currentTicker) return;
    setDownloadModal({ isOpen: true, format });
  };

  const executeDownload = () => {
    const { format } = downloadModal;
    if (!currentTicker || !format) return;
    const encodedTicker = encodeURIComponent(currentTicker);
    
    let url = `/api/download?ticker=${encodedTicker}&format=${format}&period=max`;
    if (startDate && endDate) {
      url += `&start=${startDate}&end=${endDate}`;
    }
    
    window.location.href = url;
    setDownloadModal({ isOpen: false, format: null });
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <h1 className="app-title">YuhuuFinance</h1>
        <p className="app-subtitle">A dedicated Yahoo Finance data downloader and visualizer.</p>
      </header>

      <SearchBar 
        onSearch={handleSearch} 
        onDownload={handleDownloadRequest} 
        isLoading={isLoading} 
        currentTicker={currentTicker} 
      />

      <RecentSearches searches={recentSearches} onSelect={handleSearch} />

      {error && (
        <div className="glass-panel" style={{ padding: '1.5rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
          <p style={{ color: '#f8fafc', margin: 0 }}><strong>Error:</strong> {error}</p>
        </div>
      )}

      {info && (
        <div className="glass-panel info-grid">
          <div className="info-item">
            <span className="info-label">Current Price</span>
            <span className="info-value">
              {info.currentPrice != null && info.currentPrice !== "N/A" ? `${info.currency} ${info.currentPrice}` : 'N/A'}
            </span>
          </div>
          <div className="info-item">
            <span className="info-label">Day High / Low</span>
            <span className="info-value">
              {info.regularMarketDayHigh != null ? info.regularMarketDayHigh : 'N/A'} / {info.regularMarketDayLow != null ? info.regularMarketDayLow : 'N/A'}
            </span>
          </div>
          <div className="info-item">
            <span className="info-label">Volume</span>
            <span className="info-value">
              {info.volume != null && info.volume !== "N/A" ? info.volume.toLocaleString() : 'N/A'}
            </span>
          </div>
          <div className="info-item">
            <span className="info-label">Sector</span>
            <span className="info-value">{info.sector || 'N/A'}</span>
          </div>
        </div>
      )}

      {info && info.longBusinessSummary && (
        <div className="glass-panel company-overview">
          <h3>Company Overview</h3>
          <p style={{ margin: 0, lineHeight: '1.6' }}>
            {isOverviewExpanded || info.longBusinessSummary.length <= 300
              ? info.longBusinessSummary 
              : `${info.longBusinessSummary.slice(0, 300)}...`}
            {info.longBusinessSummary.length > 300 && (
              <span 
                style={{ 
                  color: 'var(--text-primary)', 
                  cursor: 'pointer', 
                  fontWeight: 600, 
                  marginLeft: '0.25rem',
                  textDecoration: 'underline',
                  opacity: 0.9
                }}
                onClick={() => setIsOverviewExpanded(!isOverviewExpanded)}
                onMouseOver={(e) => e.target.style.opacity = 1}
                onMouseOut={(e) => e.target.style.opacity = 0.9}
              >
                {isOverviewExpanded ? 'Read less' : 'Read more'}
              </span>
            )}
          </p>
        </div>
      )}

      {info && (
        <div className="tabs-container">
          <button 
            className={`btn ${activeTab === 'chart' ? 'btn-active' : 'btn-secondary'}`}
            onClick={() => setActiveTab('chart')}
            style={{ flex: 1, padding: '0.75rem', fontWeight: 600, fontSize: '1rem' }}
          >
            Historical Price Data
          </button>
          <button 
            className={`btn ${activeTab === 'options' ? 'btn-active' : 'btn-secondary'}`}
            onClick={() => setActiveTab('options')}
            style={{ flex: 1, padding: '0.75rem', fontWeight: 600, fontSize: '1rem' }}
          >
            Options Chain Data
          </button>
        </div>
      )}

      {activeTab === 'chart' && data.length > 0 && (
        <>
          <DataFilter 
            data={data} 
            startDate={startDate} 
            endDate={endDate} 
            setDateRange={setDateRange} 
          />
          <PriceChart data={filteredData} ticker={currentTicker} />
          <DataTable data={filteredData} />
        </>
      )}

      {activeTab === 'options' && info && (
        <OptionsDownloader ticker={currentTicker} optionsDates={info.options} />
      )}

      <ConfirmationModal 
        isOpen={downloadModal.isOpen}
        onConfirm={executeDownload}
        onCancel={() => setDownloadModal({ isOpen: false, format: null })}
        details={{
          ticker: currentTicker,
          dataType: 'Historical Prices',
          period: (startDate && endDate) ? `${startDate} to ${endDate}` : 'Max Available',
          format: downloadModal.format === 'excel' ? 'Excel (.xlsx)' : 'CSV'
        }}
      />
    </div>
  );
}

export default App;
