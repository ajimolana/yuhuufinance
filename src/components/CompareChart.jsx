import { useEffect, useRef, useState } from 'react';
import { createChart, CrosshairMode, LineStyle } from 'lightweight-charts';
import { fixMonthTicks } from '../lib/chartTicks';
import { formatDate, formatPct } from '../lib/format';

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * One line per stock, each showing its % change since the start of the period, on one shared
 * axis (indexed to 0%, so different prices and currencies compare fairly).
 * series: [{ symbol, color (CSS var name), points: [{ time, value }] }]
 */
export default function CompareChart({ series, theme, resetToken }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);
  const linesRef = useRef(new Map());
  const [hover, setHover] = useState(null);
  const shape = series.map((s) => `${s.symbol}:${s.color}`).join(',');

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return undefined;
    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: { background: { type: 'solid', color: 'transparent' }, textColor: cssVar('--text-2'), fontFamily: cssVar('--font') },
      grid: { vertLines: { visible: false }, horzLines: { color: cssVar('--chart-grid') } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderColor: cssVar('--border'), fixLeftEdge: true, fixRightEdge: true },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: cssVar('--border-strong'), width: 1, style: 2, labelVisible: false },
        horzLine: { color: cssVar('--border-strong'), width: 1, style: 2 },
      },
      localization: { priceFormatter: formatPct },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: { time: true, price: false } },
    });

    const lines = new Map();
    series.forEach((s, i) => {
      const line = chart.addLineSeries({
        color: cssVar(s.color),
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerRadius: 4,
        priceFormat: { type: 'custom', formatter: formatPct, minMove: 0.01 },
      });
      if (i === 0) {
        line.createPriceLine({ price: 0, color: cssVar('--text-3'), lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false });
      }
      lines.set(s.symbol, line);
    });
    fixMonthTicks(chart);
    chartRef.current = chart;
    linesRef.current = lines;

    chart.subscribeCrosshairMove((param) => {
      if (!param.point || !param.time || param.point.x < 0) {
        setHover(null);
        return;
      }
      const values = [...lines.entries()].map(([symbol, line]) => ({ symbol, value: param.seriesData.get(line)?.value }));
      let left = param.point.x + 16;
      if (left + 190 > el.clientWidth) left = Math.max(0, param.point.x - 206);
      setHover({ left, time: param.time, values });
    });

    const ro = new ResizeObserver(([entry]) => {
      const visible = chart.timeScale().getVisibleLogicalRange();
      chart.applyOptions({ width: entry.contentRect.width, height: entry.contentRect.height });
      if (visible) chart.timeScale().setVisibleLogicalRange(visible);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      linesRef.current = new Map();
    };
    // `series` data is pushed below; the chart is rebuilt only when the lines themselves change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, theme]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    series.forEach((s) => linesRef.current.get(s.symbol)?.setData(s.points));
    chart.timeScale().fitContent();
  }, [series, shape, theme, resetToken]);

  const colorOf = Object.fromEntries(series.map((s) => [s.symbol, s.color]));
  return (
    <div className="chart-wrap" onMouseLeave={() => setHover(null)}>
      <div ref={canvasRef} className="chart-canvas" role="img" aria-label="Percentage change of each stock over the period" />
      {hover && (
        <div className="chart-tooltip" style={{ left: hover.left }}>
          <div className="chart-tooltip-date">{formatDate(String(hover.time))}</div>
          <dl>
            {hover.values.map((v) => (
              <div key={v.symbol} style={{ display: 'contents' }}>
                <dt>
                  <span className="swatch" style={{ background: `var(${colorOf[v.symbol]})` }} />
                  {v.symbol}
                </dt>
                <dd>{formatPct(v.value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
