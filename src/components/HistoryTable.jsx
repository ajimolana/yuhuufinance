import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { direction, formatDate, formatInteger, formatPercent, formatPrice, isNum } from '../lib/format';

const PAGE_SIZES = [20, 50, 100];

export default function HistoryTable({ rows, currency }) {
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);

  // Newest first, with day-over-day change.
  const table = useMemo(() => {
    const out = rows.map((r, i) => {
      const prev = rows[i - 1]?.Close;
      const change = isNum(prev) && isNum(r.Close) && prev !== 0 ? ((r.Close - prev) / prev) * 100 : null;
      return { ...r, change };
    });
    return out.reverse();
  }, [rows]);

  const totalPages = Math.max(1, Math.ceil(table.length / pageSize));
  const current = Math.min(page, totalPages);
  const from = (current - 1) * pageSize;
  const pageRows = table.slice(from, from + pageSize);

  if (table.length === 0) {
    return <div className="empty">No prices in this date range.</div>;
  }

  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Open</th>
              <th scope="col">High</th>
              <th scope="col">Low</th>
              <th scope="col">Close</th>
              <th scope="col">Change</th>
              <th scope="col">Volume</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.Date}>
                <td>{formatDate(r.Date)}</td>
                <td>{formatPrice(r.Open, currency)}</td>
                <td>{formatPrice(r.High, currency)}</td>
                <td>{formatPrice(r.Low, currency)}</td>
                <td style={{ fontWeight: 600 }}>{formatPrice(r.Close, currency)}</td>
                <td className={direction(r.change)}>{formatPercent(r.change)}</td>
                <td>{formatInteger(r.Volume)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <span>
          Showing {from + 1}–{Math.min(from + pageSize, table.length)} of {formatInteger(table.length)} days
        </span>
        <div className="pager-buttons">
          <label className="sr-only" htmlFor="page-size">
            Rows per page
          </label>
          <select
            id="page-size"
            className="input"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n} per page
              </option>
            ))}
          </select>
          <button className="icon-btn" aria-label="Previous page" disabled={current === 1} onClick={() => setPage(current - 1)}>
            <ChevronLeft size={20} />
          </button>
          <span className="num">
            {current} / {totalPages}
          </span>
          <button
            className="icon-btn"
            aria-label="Next page"
            disabled={current === totalPages}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
    </>
  );
}
