import React, { useEffect, useRef, useState } from 'react';
import { createChart } from 'lightweight-charts';
import { ZoomIn, ZoomOut, Maximize, MousePointer2, Eye, EyeOff } from 'lucide-react';

export default function PriceChart({ data, ticker }) {
  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);
  const [tooltip, setTooltip] = useState({ visible: false, x: 0, y: 0, data: null });
  
  const [showPrice, setShowPrice] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [showSMA, setShowSMA] = useState(true);
  const seriesRefs = useRef({ candlestick: null, volume: null, sma: null });
  
  // Box Zoom State
  const [isBoxZoomMode, setIsBoxZoomMode] = useState(false);
  const [zoomBox, setZoomBox] = useState(null);
  const isZoomingRef = useRef(false);
  const startXRef = useRef(null);

  useEffect(() => {
    if (!chartContainerRef.current || !data || data.length === 0) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: 'solid', color: 'transparent' },
        textColor: '#94a3b8',
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.05)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.05)' },
      },
      crosshair: {
        mode: 1,
        vertLine: { width: 1, color: 'rgba(224, 227, 235, 0.4)', style: 0, labelVisible: false },
        horzLine: { width: 1, color: 'rgba(224, 227, 235, 0.4)', style: 0, labelVisible: false },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        scaleMargins: { top: 0.1, bottom: 0.15 },
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        timeVisible: true,
        fixLeftEdge: true,
        fixRightEdge: true,
        tickMarkFormatter: (time) => {
          const d = new Date(typeof time === 'string' ? time : time * 1000);
          const year = d.getFullYear();
          const month = String(d.getMonth() + 1).padStart(2, '0');
          const day = String(d.getDate()).padStart(2, '0');
          return `${year}-${month}-${day}`;
        },
      },
    });

    const candlestickSeries = chart.addCandlestickSeries({
      upColor: '#10b981',
      downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#ef4444',
    });
    seriesRefs.current.candlestick = candlestickSeries;

    const volumeSeries = chart.addHistogramSeries({
      color: '#26a69a',
      priceFormat: { type: 'volume' },
      priceScaleId: '', 
    });
    seriesRefs.current.volume = volumeSeries;

    // In lightweight-charts, overlay scale margins must be applied directly to the priceScale()
    volumeSeries.priceScale().applyOptions({
      scaleMargins: {
        top: 0.85,
        bottom: 0,
      },
    });

    const formattedData = data
      .filter(item => item.Open != null && item.High != null && item.Low != null && item.Close != null && (item.Date != null || item.Datetime != null))
      .map(item => {
        const dateStr = item.Date || item.Datetime;
        const isDateOnly = dateStr.length === 10;
        const time = isDateOnly ? dateStr : new Date(dateStr).getTime() / 1000;
        return {
          time, open: item.Open, high: item.High, low: item.Low, close: item.Close, volume: item.Volume || 0,
        };
      });

    formattedData.sort((a, b) => {
      const timeA = typeof a.time === 'string' ? new Date(a.time).getTime() : a.time;
      const timeB = typeof b.time === 'string' ? new Date(b.time).getTime() : b.time;
      return timeA - timeB;
    });

    candlestickSeries.setData(formattedData);
    volumeSeries.setData(formattedData.map(d => ({
      time: d.time, value: d.volume, color: d.close > d.open ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)',
    })));

    // Calculate 50-day SMA
    const smaData = [];
    const smaPeriod = 50;
    for (let i = 0; i < formattedData.length; i++) {
      if (i < smaPeriod - 1) continue;
      let sum = 0;
      for (let j = 0; j < smaPeriod; j++) sum += formattedData[i - j].close;
      smaData.push({ time: formattedData[i].time, value: sum / smaPeriod });
    }

    const smaSeries = chart.addLineSeries({
      color: '#f59e0b', // Amber color for SMA
      lineWidth: 2,
      crosshairMarkerVisible: false,
      priceLineVisible: false,
    });
    seriesRefs.current.sma = smaSeries;
    smaSeries.setData(smaData);

    chart.timeScale().fitContent();
    chartRef.current = chart;

    chart.subscribeCrosshairMove(param => {
      if (param.point === undefined || !param.time || param.point.x < 0 || param.point.x > chartContainerRef.current.clientWidth || param.point.y < 0 || param.point.y > chartContainerRef.current.clientHeight) {
        setTooltip({ visible: false, x: 0, y: 0, data: null });
      } else {
        const candleData = param.seriesData.get(candlestickSeries);
        const volData = param.seriesData.get(volumeSeries);
        const smaDataPoint = param.seriesData.get(smaSeries);
        if (candleData) {
          setTooltip({
            visible: true, x: param.point.x, y: param.point.y,
            data: {
              ...candleData, 
              volume: volData ? volData.value : null,
              sma: smaDataPoint ? smaDataPoint.value : null,
              time: typeof param.time === 'string' ? param.time : new Date(param.time * 1000).toISOString().split('T')[0]
            }
          });
        }
      }
    });

    // Use ResizeObserver to completely fix cropped numbers by perfectly conforming to the parent container
    const resizeObserver = new ResizeObserver(entries => {
      if (entries.length === 0 || entries[0].target !== chartContainerRef.current) return;
      const newRect = entries[0].contentRect;
      chart.applyOptions({ width: newRect.width, height: newRect.height });
    });
    resizeObserver.observe(chartContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [data, ticker]);

  useEffect(() => {
    if (seriesRefs.current.candlestick) {
      seriesRefs.current.candlestick.applyOptions({ visible: showPrice });
    }
    if (seriesRefs.current.volume) {
      seriesRefs.current.volume.applyOptions({ visible: showVolume });
    }
    if (seriesRefs.current.sma) {
      seriesRefs.current.sma.applyOptions({ visible: showSMA });
    }
  }, [showPrice, showVolume, showSMA]);

  useEffect(() => {
    if (chartRef.current) {
      // Disables default drag-to-pan when in Box Zoom Mode
      chartRef.current.applyOptions({
        handleScroll: {
          pressedMouseMove: !isBoxZoomMode,
          mouseWheel: true,
          horzTouchDrag: !isBoxZoomMode,
          vertTouchDrag: !isBoxZoomMode,
        },
        handleScale: {
          axisPressedMouseMove: !isBoxZoomMode,
        }
      });
    }
  }, [isBoxZoomMode]);

  // Handle Marquee Zoom Events
  const handleMouseDown = (e) => {
    if (isBoxZoomMode) {
      const rect = chartContainerRef.current.getBoundingClientRect();
      isZoomingRef.current = true;
      startXRef.current = e.clientX - rect.left;
      setZoomBox({ left: startXRef.current, width: 0 });
    }
  };

  const handleMouseMove = (e) => {
    if (isZoomingRef.current) {
      const rect = chartContainerRef.current.getBoundingClientRect();
      const currentX = e.clientX - rect.left;
      const left = Math.min(startXRef.current, currentX);
      const width = Math.abs(currentX - startXRef.current);
      setZoomBox({ left, width });
    }
  };

  const handleMouseUp = (e) => {
    if (isZoomingRef.current) {
      isZoomingRef.current = false;
      const rect = chartContainerRef.current.getBoundingClientRect();
      const endX = e.clientX - rect.left;
      setZoomBox(null);
      setIsBoxZoomMode(false); // Automatically turn off after zooming
      
      if (chartRef.current) {
        const timeScale = chartRef.current.timeScale();
        const startLogical = timeScale.coordinateToLogical(startXRef.current);
        const endLogical = timeScale.coordinateToLogical(endX);

        if (startLogical !== null && endLogical !== null && Math.abs(startLogical - endLogical) > 0.5) {
          timeScale.setVisibleLogicalRange({
            from: Math.min(startLogical, endLogical),
            to: Math.max(startLogical, endLogical)
          });
        }
      }
    }
  };

  const handleResetZoom = () => { if (chartRef.current) chartRef.current.timeScale().fitContent(); };

  return (
    <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="info-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, color: '#f8fafc' }}>{ticker ? `${ticker} Price History` : 'Price History'}</h3>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '0.25rem', marginRight: '0.5rem' }}>
            <button
              className="btn"
              style={{ 
                padding: '0.4rem 0.6rem', fontSize: '0.75rem', height: '100%', 
                backgroundColor: showPrice ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                color: showPrice ? '#60a5fa' : '#64748b',
                borderColor: showPrice ? 'rgba(59, 130, 246, 0.3)' : 'var(--panel-border)',
                display: 'flex', alignItems: 'center', gap: '0.35rem', transition: 'all 0.2s'
              }}
              onClick={() => setShowPrice(!showPrice)}
              title="Toggle Price Visibility"
            >
              {showPrice ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>Price</span>
            </button>
            <button
              className="btn"
              style={{ 
                padding: '0.4rem 0.6rem', fontSize: '0.75rem', height: '100%', 
                backgroundColor: showVolume ? 'rgba(38, 166, 154, 0.15)' : 'transparent',
                color: showVolume ? '#5eead4' : '#64748b',
                borderColor: showVolume ? 'rgba(38, 166, 154, 0.3)' : 'var(--panel-border)',
                display: 'flex', alignItems: 'center', gap: '0.35rem', transition: 'all 0.2s'
              }}
              onClick={() => setShowVolume(!showVolume)}
              title="Toggle Volume Visibility"
            >
              {showVolume ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>Volume</span>
            </button>
            <button
              className="btn"
              style={{ 
                padding: '0.4rem 0.6rem', fontSize: '0.75rem', height: '100%', 
                backgroundColor: showSMA ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
                color: showSMA ? '#fbbf24' : '#64748b',
                borderColor: showSMA ? 'rgba(245, 158, 11, 0.3)' : 'var(--panel-border)',
                display: 'flex', alignItems: 'center', gap: '0.35rem', transition: 'all 0.2s'
              }}
              onClick={() => setShowSMA(!showSMA)}
              title="Toggle SMA Visibility"
            >
              {showSMA ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>SMA(50)</span>
            </button>
          </div>
          <div style={{ width: '1px', height: '24px', background: 'rgba(255,255,255,0.1)' }}></div>
          <button 
            className="btn" 
            style={{ 
              padding: '0.5rem', 
              backgroundColor: isBoxZoomMode ? '#3b82f6' : 'rgba(255, 255, 255, 0.05)',
              color: isBoxZoomMode ? '#ffffff' : '#f8fafc',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '6px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }} 
            onClick={() => setIsBoxZoomMode(!isBoxZoomMode)}
            title="Enable Box Zoom"
          >
            <MousePointer2 size={16} />
            <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Select Area</span>
          </button>
          
          <button className="btn btn-secondary" onClick={handleResetZoom} style={{ padding: '0.5rem' }} title="Reset Zoom">
            <Maximize size={18} />
          </button>
        </div>
      </div>
      
      <div 
        style={{ position: 'relative', width: '100%', height: '50vh', minHeight: '350px', maxHeight: '500px' }}
        onMouseDownCapture={handleMouseDown}
        onMouseMoveCapture={handleMouseMove}
        onMouseUpCapture={handleMouseUp}
        onMouseLeaveCapture={handleMouseUp}
      >
        <div ref={chartContainerRef} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, cursor: isBoxZoomMode ? 'crosshair' : 'default' }} />

        {/* Selection Box Overlay */}
        {zoomBox && (
          <div 
            style={{
              position: 'absolute',
              top: 0,
              left: zoomBox.left,
              width: zoomBox.width,
              height: '100%',
              backgroundColor: 'rgba(59, 130, 246, 0.2)',
              borderLeft: '1px solid #3b82f6',
              borderRight: '1px solid #3b82f6',
              zIndex: 20,
              pointerEvents: 'none'
            }}
          />
        )}

        {/* Tooltip Overlay */}
        {tooltip.visible && tooltip.data && (
          <div 
            style={{
              position: 'absolute', top: '10px', left: '10px', zIndex: 10, pointerEvents: 'none',
              background: 'rgba(15, 23, 42, 0.8)', border: '1px solid rgba(255,255,255,0.1)',
              padding: '8px 12px', borderRadius: '6px', fontSize: '0.85rem', color: '#f8fafc',
              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.2)'
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: '4px', color: '#94a3b8' }}>{tooltip.data.time}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto auto', columnGap: '12px', rowGap: '4px' }}>
              <span>Open:</span> <span style={{ textAlign: 'right' }}>{tooltip.data.open.toFixed(2)}</span>
              <span>High:</span> <span style={{ textAlign: 'right', color: '#10b981' }}>{tooltip.data.high.toFixed(2)}</span>
              <span>Low:</span> <span style={{ textAlign: 'right', color: '#ef4444' }}>{tooltip.data.low.toFixed(2)}</span>
              <span>Close:</span> <span style={{ textAlign: 'right' }}>{tooltip.data.close.toFixed(2)}</span>
              {tooltip.data.volume && (
                <><span>Volume:</span> <span style={{ textAlign: 'right' }}>{tooltip.data.volume.toLocaleString()}</span></>
              )}
              {tooltip.data.sma && (
                <><span>SMA(50):</span> <span style={{ textAlign: 'right', color: '#f59e0b' }}>{tooltip.data.sma.toFixed(2)}</span></>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
