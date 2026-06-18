import React from 'react';

export default function ConfirmationModal({ isOpen, onConfirm, onCancel, details }) {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div className="modal-content glass-panel">
        <h3 style={{ margin: '0 0 1.5rem 0', color: '#f8fafc', fontSize: '1.5rem' }}>Confirm Download</h3>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--panel-border)', paddingBottom: '0.5rem' }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Ticker:</span>
            <strong style={{ color: 'var(--text-primary)' }}>{details.ticker}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--panel-border)', paddingBottom: '0.5rem' }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Data Type:</span>
            <strong style={{ color: 'var(--text-primary)' }}>{details.dataType}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--panel-border)', paddingBottom: '0.5rem' }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Period / Date:</span>
            <strong style={{ color: 'var(--text-primary)' }}>{details.period}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--panel-border)', paddingBottom: '0.5rem' }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Format:</span>
            <strong style={{ color: 'var(--text-primary)' }}>{details.format}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn btn-success" onClick={onConfirm}>
            Confirm & Download
          </button>
        </div>
      </div>
    </div>
  );
}
