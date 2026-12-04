import { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileText, X } from 'lucide-react';
import { downloadFile } from '../lib/api';
import { formatDate } from '../lib/format';

const FORMATS = [
  { id: 'excel', label: 'Excel (.xlsx)', icon: FileSpreadsheet },
  { id: 'csv', label: 'CSV', icon: FileText },
];

/**
 * kind="history": pick a date range + format.  kind="options": pick calls/puts + format.
 * Remembers the chosen format between visits.
 */
export default function DownloadDialog({ open, onClose, kind, ticker, range, bounds, expiry }) {
  const [format, setFormat] = useState(() => localStorage.getItem('yuhuu_format') || 'excel');
  const [start, setStart] = useState(range?.start || '');
  const [end, setEnd] = useState(range?.end || '');
  const [optType, setOptType] = useState('both');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    dialogRef.current?.querySelector('button[data-autofocus]')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const rangeInvalid = kind === 'history' && (!start || !end || start > end);

  const run = async () => {
    setBusy(true);
    setError('');
    localStorage.setItem('yuhuu_format', format);
    try {
      if (kind === 'history') {
        await downloadFile('/api/download', { ticker, format, start, end });
      } else {
        await downloadFile('/api/options_download', { ticker, date: expiry, format, type: optType });
      }
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dl-title" ref={dialogRef}>
        <div className="dialog-head">
          <div>
            <h2 id="dl-title">Download {kind === 'history' ? 'price history' : 'options'}</h2>
            <p className="muted" style={{ fontSize: '0.9rem' }}>
              {ticker}
              {kind === 'options' && ` · expires ${formatDate(expiry)}`}
            </p>
          </div>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {kind === 'history' ? (
          <div className="field">
            <span className="field-label">Dates</span>
            <div className="date-pair">
              <input
                className="input"
                type="date"
                aria-label="From"
                value={start}
                min={bounds?.start}
                max={end || bounds?.end}
                onChange={(e) => setStart(e.target.value)}
              />
              <span className="muted">to</span>
              <input
                className="input"
                type="date"
                aria-label="To"
                value={end}
                min={start || bounds?.start}
                max={bounds?.end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </div>
            <span className="field-help">
              {rangeInvalid
                ? 'The start date must be before the end date.'
                : bounds?.start
                  ? 'Filled in from the chart. History is available from ' + formatDate(bounds.start) + '.'
                  : 'Filled in from the chart.'}
            </span>
          </div>
        ) : (
          <div className="field">
            <span className="field-label">Include</span>
            <div className="segmented" role="group" aria-label="Include">
              {[
                ['both', 'Calls & puts'],
                ['calls', 'Calls only'],
                ['puts', 'Puts only'],
              ].map(([id, label]) => (
                <button key={id} aria-pressed={optType === id} onClick={() => setOptType(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="field">
          <span className="field-label">File type</span>
          <div className="segmented" role="group" aria-label="File type">
            {FORMATS.map(({ id, label, icon: Icon }) => (
              <button key={id} aria-pressed={format === id} onClick={() => setFormat(id)}>
                <Icon size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          {kind === 'options' && format === 'excel' && optType === 'both' && (
            <span className="field-help">Calls and puts go on separate sheets.</span>
          )}
        </div>

        {error && (
          <p className="notice notice-error" role="alert" style={{ fontSize: '0.9rem' }}>
            {error}
          </p>
        )}

        <div className="dialog-actions">
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" data-autofocus onClick={run} disabled={busy || rangeInvalid}>
            {busy ? <span className="spinner" aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
            {busy ? 'Preparing…' : 'Download'}
          </button>
        </div>
      </div>
    </div>
  );
}
