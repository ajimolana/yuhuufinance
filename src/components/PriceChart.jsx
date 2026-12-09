import { useEffect, useRef, useState } from 'react';
import { createChart, CrosshairMode, LineStyle } from 'lightweight-charts';
import { fixMonthTicks } from '../lib/chartTicks';
import { decimalsFor, formatDate, formatInteger, formatPrice } from '../lib/format';

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function hexToRgba(hex, alpha) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * rows: [{ Date, Open, High, Low, Close, Volume, sma }] already limited to the selected range.
 * baseline: price at the start of the period. In line mode the chart is green above it and red
 * below it, with a dotted line marking it.
 */
export default function PriceChart({ rows, mode, showVolume, showSMA, theme, currency, baseline, resetToken }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef({});
  const baseLineRef = useRef(null);
  const [hover, setHover] = useState(null);

  // Create the chart once per mode/theme; data is set in the next effect.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return undefined;

    const text2 = cssVar('--text-2');
    const grid = cssVar('--chart-grid');
    const border = cssVar('--border');
    const decimals = decimalsFor(currency);

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: { background: { type: 'solid', color: 'transparent' }, textColor: text2, fontFamily: cssVar('--font') },
      grid: { vertLines: { visible: false }, horzLines: { color: grid } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderColor: border, fixLeftEdge: true, fixRightEdge: true },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: cssVar('--border-strong'), width: 1, style: 2, labelVisible: false },
        horzLine: { color: cssVar('--border-strong'), width: 1, style: 2 },
      },
      localization: { priceFormatter: (p) => formatPrice(p, currency) },
      // The chart must never trap page scrolling: the mouse wheel and vertical swipes scroll the
      // page. Zoom by pinching or dragging the date axis; drag sideways to move.
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: { time: true, price: false } },
    });

    const priceFormat = { type: 'price', precision: decimals, minMove: 1 / 10 ** decimals };
    const main =
      mode === 'candle'
        ? chart.addCandlestickSeries({
            upColor: cssVar('--up'),
            downColor: cssVar('--down'),
            wickUpColor: cssVar('--up'),
            wickDownColor: cssVar('--down'),
            borderVisible: false,
            priceFormat,
          })
        : chart.addBaselineSeries({
            lineWidth: 2,
            priceFormat,
            priceLineVisible: false,
            lastValueVisible: true,
            topLineColor: cssVar('--up'),
            topFillColor1: hexToRgba(cssVar('--up'), 0.32),
            topFillColor2: hexToRgba(cssVar('--up'), 0.04),
            bottomLineColor: cssVar('--down'),
            bottomFillColor1: hexToRgba(cssVar('--down'), 0.04),
            bottomFillColor2: hexToRgba(cssVar('--down'), 0.32),
          });

    const volume = chart.addHistogramSeries({
      priceScaleId: 'volume',
      priceFormat: { type: 'volume' },
      color: cssVar('--chart-volume'),
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });

    const sma = chart.addLineSeries({
      color: cssVar('--chart-sma'),
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    fixMonthTicks(chart);
    chartRef.current = chart;
    seriesRef.current = { main, volume, sma };

    chart.subscribeCrosshairMove((param) => {
      if (!param.point || !param.time || param.point.x < 0 || param.point.y < 0) {
        setHover(null);
        return;
      }
      const bar = param.seriesData.get(main);
      if (!bar) {
        setHover(null);
        return;
      }
      let left = param.point.x + 16;
      if (left + 200 > el.clientWidth) left = Math.max(0, param.point.x - 216);
      setHover({
        left,
        time: param.time,
        bar,
        volume: param.seriesData.get(volume)?.value,
        sma: param.seriesData.get(sma)?.value,
      });
    });

    // Keep showing the same dates when the box changes size (rotating a phone, resizing a window).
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
      seriesRef.current = {};
      baseLineRef.current = null;
    };
  }, [mode, theme, currency]);

  // Push data and visibility into the existing chart.
  useEffect(() => {
    const chart = chartRef.current;
    const { main, volume, sma } = seriesRef.current;
    if (!chart || !main) return;

    const clean = rows.filter((r) => r.Close != null && r.Open != null && r.High != null && r.Low != null);
    const time = (r) => r.Date.slice(0, 10);

    if (mode === 'candle') {
      main.setData(clean.map((r) => ({ time: time(r), open: r.Open, high: r.High, low: r.Low, close: r.Close })));
    } else {
      const base = baseline ?? clean[0]?.Close;
      if (base != null) main.applyOptions({ baseValue: { type: 'price', price: base } });
      main.setData(clean.map((r) => ({ time: time(r), value: r.Close })));
      if (baseLineRef.current) main.removePriceLine(baseLineRef.current);
      baseLineRef.current =
        base != null
          ? main.createPriceLine({
              price: base,
              color: cssVar('--text-3'),
              lineWidth: 1,
              lineStyle: LineStyle.Dotted,
              axisLabelVisible: false,
            })
          : null;
    }

    volume.setData(showVolume ? clean.map((r) => ({ time: time(r), value: r.Volume || 0 })) : []);
    sma.setData(showSMA ? clean.filter((r) => r.sma != null).map((r) => ({ time: time(r), value: r.sma })) : []);
    main.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: showVolume ? 0.22 : 0.05 } });

    chart.timeScale().fitContent();
  }, [rows, mode, showVolume, showSMA, baseline, theme, currency, resetToken]);

  const bar = hover?.bar;
  return (
    <div className="chart-wrap" onMouseLeave={() => setHover(null)}>
      <div ref={canvasRef} className="chart-canvas" role="img" aria-label="Price chart for the selected period" />
      {hover && bar && (
        <div className="chart-tooltip" style={{ left: hover.left }}>
          <div className="chart-tooltip-date">{formatDate(String(hover.time))}</div>
          <dl>
            {mode === 'candle' ? (
              <>
                <dt>Open</dt>
                <dd>{formatPrice(bar.open, currency)}</dd>
                <dt>High</dt>
                <dd>{formatPrice(bar.high, currency)}</dd>
                <dt>Low</dt>
                <dd>{formatPrice(bar.low, currency)}</dd>
                <dt>Close</dt>
                <dd>{formatPrice(bar.close, currency)}</dd>
              </>
            ) : (
              <>
                <dt>Close</dt>
                <dd>{formatPrice(bar.value, currency)}</dd>
              </>
            )}
            {hover.sma != null && (
              <>
                <dt>50-day avg</dt>
                <dd>{formatPrice(hover.sma, currency)}</dd>
              </>
            )}
            {hover.volume != null && (
              <>
                <dt>Volume</dt>
                <dd>{formatInteger(hover.volume)}</dd>
              </>
            )}
          </dl>
        </div>
      )}
    </div>
  );
}
