import React from 'react';
import { subMonths, subYears, format, parseISO, isAfter, isBefore, startOfDay, endOfDay } from 'date-fns';

export default function DataFilter({ data, startDate, endDate, setDateRange }) {
  if (!data || data.length === 0) return null;

  // Get absolute min and max dates from data
  const maxDateStr = data[data.length - 1]?.Date || data[data.length - 1]?.Datetime;
  const minDateStr = data[0]?.Date || data[0]?.Datetime;
  
  if (!maxDateStr || !minDateStr) return null;

  const maxDate = parseISO(maxDateStr);
  const minDate = parseISO(minDateStr);

  const handleQuickFilter = (period) => {
    let start = maxDate;
    
    switch (period) {
      case '1M': start = subMonths(maxDate, 1); break;
      case '3M': start = subMonths(maxDate, 3); break;
      case '6M': start = subMonths(maxDate, 6); break;
      case '1Y': start = subYears(maxDate, 1); break;
      case '5Y': start = subYears(maxDate, 5); break;
      case 'MAX': start = minDate; break;
      default: start = minDate;
    }

    // Ensure start doesn't go before available data
    if (isBefore(start, minDate)) {
      start = minDate;
    }

    setDateRange(format(start, 'yyyy-MM-dd'), format(maxDate, 'yyyy-MM-dd'));
  };

  return (
    <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <h3 style={{ margin: 0, color: '#f8fafc' }}>Filter Data Range</h3>
        <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', backgroundColor: 'rgba(255,255,255,0.05)', padding: '0.4rem 0.8rem', borderRadius: '4px' }}>
          Available History: <strong style={{ color: '#f8fafc' }}>{minDateStr.split(' ')[0]}</strong> to <strong style={{ color: '#f8fafc' }}>{maxDateStr.split(' ')[0]}</strong>
        </span>
      </div>
      
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {['1M', '3M', '6M', '1Y', '5Y', 'MAX'].map(period => (
            <button 
              key={period}
              className="btn btn-secondary" 
              style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
              onClick={() => handleQuickFilter(period)}
            >
              {period}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginLeft: 'auto' }}>
          <input 
            type="date" 
            className="input-field" 
            style={{ padding: '0.5rem' }}
            value={startDate || ''}
            min={format(minDate, 'yyyy-MM-dd')}
            max={endDate || format(maxDate, 'yyyy-MM-dd')}
            onChange={(e) => setDateRange(e.target.value, endDate)}
          />
          <span style={{ color: 'var(--text-secondary)' }}>to</span>
          <input 
            type="date" 
            className="input-field" 
            style={{ padding: '0.5rem' }}
            value={endDate || ''}
            min={startDate || format(minDate, 'yyyy-MM-dd')}
            max={format(maxDate, 'yyyy-MM-dd')}
            onChange={(e) => setDateRange(startDate, e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
