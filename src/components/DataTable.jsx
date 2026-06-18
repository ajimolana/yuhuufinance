import React, { useState, useMemo } from 'react';

export default function DataTable({ data }) {
  const [rowsPerPage, setRowsPerPage] = useState('10');
  const [customRows, setCustomRows] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  if (!data || data.length === 0) {
    return null;
  }

  // Reverse data to show newest first
  const reversedData = useMemo(() => [...data].reverse(), [data]);

  const activeRowsPerPage = useMemo(() => {
    if (rowsPerPage === 'max') return reversedData.length;
    if (rowsPerPage === 'custom') return Math.max(1, customRows);
    return parseInt(rowsPerPage, 10) || 10;
  }, [rowsPerPage, customRows, reversedData.length]);

  const totalPages = Math.ceil(reversedData.length / activeRowsPerPage);
  
  // Ensure current page is valid
  const safeCurrentPage = Math.max(1, Math.min(currentPage, totalPages));

  const startIndex = (safeCurrentPage - 1) * activeRowsPerPage;
  const endIndex = startIndex + activeRowsPerPage;
  const currentData = reversedData.slice(startIndex, endIndex);

  const handleRowsChange = (e) => {
    setRowsPerPage(e.target.value);
    setCurrentPage(1); // reset to first page on change
  };

  return (
    <div className="glass-panel">
      <div className="info-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <h3 style={{ margin: 0, color: '#f8fafc' }}>Historical Data</h3>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          <span>Rows per page:</span>
          <select 
            value={rowsPerPage} 
            onChange={handleRowsChange}
            className="input-field"
            style={{ padding: '0.4rem', fontSize: '0.9rem' }}
          >
            <option value="10">10</option>
            <option value="50">50</option>
            <option value="max">Max</option>
            <option value="custom">Custom...</option>
          </select>
          
          {rowsPerPage === 'custom' && (
            <input 
              type="number" 
              min="1"
              value={customRows} 
              onChange={(e) => {
                setCustomRows(parseInt(e.target.value, 10) || 1);
                setCurrentPage(1);
              }}
              className="input-field"
              style={{ width: '80px', padding: '0.4rem', fontSize: '0.9rem' }}
            />
          )}
        </div>
      </div>
      
      <div className="table-container" style={{ paddingBottom: totalPages > 1 ? '0' : '2rem' }}>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Open</th>
              <th>High</th>
              <th>Low</th>
              <th>Close</th>
              <th>Volume</th>
            </tr>
          </thead>
          <tbody>
            {currentData.map((row, i) => (
              <tr key={i}>
                <td>{row.Date || row.Datetime}</td>
                <td>{row.Open?.toFixed(2) || '-'}</td>
                <td>{row.High?.toFixed(2) || '-'}</td>
                <td>{row.Low?.toFixed(2) || '-'}</td>
                <td>{row.Close?.toFixed(2) || '-'}</td>
                <td>{row.Volume?.toLocaleString() || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div style={{ 
          padding: '1.5rem 2rem', 
          borderTop: '1px solid var(--panel-border)', 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Showing {startIndex + 1} to {Math.min(endIndex, reversedData.length)} of {reversedData.length} entries
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button 
              className="btn btn-secondary" 
              disabled={safeCurrentPage === 1}
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              style={{ padding: '0.5rem 1.2rem', fontSize: '0.9rem' }}
            >
              Previous
            </button>
            <span style={{ 
              display: 'flex', 
              alignItems: 'center', 
              padding: '0 0.5rem', 
              color: 'var(--text-primary)',
              fontWeight: '500'
            }}>
              Page {safeCurrentPage} of {totalPages}
            </span>
            <button 
              className="btn btn-secondary" 
              disabled={safeCurrentPage === totalPages}
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              style={{ padding: '0.5rem 1.2rem', fontSize: '0.9rem' }}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
