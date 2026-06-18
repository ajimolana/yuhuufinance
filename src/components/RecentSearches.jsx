import React from 'react';

const RecentSearches = ({ searches, onSelect }) => {
  if (!searches || searches.length === 0) return null;

  return (
    <div className="recent-searches">
      <span className="recent-searches-label">Recent:</span>
      {searches.map(ticker => (
        <button 
          key={ticker} 
          className="chip" 
          onClick={() => onSelect(ticker)}
          aria-label={`Search for ${ticker}`}
        >
          {ticker}
        </button>
      ))}
    </div>
  );
};

export default RecentSearches;
