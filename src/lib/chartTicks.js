// Month labels on the date axis of Lightweight Charts.
//
// The library keeps labels at least ~80 px apart. On a one-year chart that is more trading days
// than some IDX months have (holiday months can have 15 to 17), so a month's label is dropped for
// being too close to the previous one, and a day a few bars later is labelled instead: the axis
// reads "May, 3, Jul". When labels are that far apart, a day near the start of a month can only
// be such a stand-in, so it is shown as the month.

const DAY_OF_MONTH = 2; // TickMarkType.DayOfMonth
// Bars between labels from which a month has room for at most one label. Below this the chart
// shows ordinary day labels (12, 19, 26) and they are left alone.
const SPARSE_BARS_PER_LABEL = 12;
// A stand-in falls within the first few trading days of its month.
const STAND_IN_MAX_DAY = 10;

/** Call once after createChart. Times must be 'YYYY-MM-DD' strings. */
export function fixMonthTicks(chart) {
  let sparse = false;

  const tickMarkFormatter = (time, type, locale) => {
    if (!sparse || type !== DAY_OF_MONTH || typeof time !== 'string') return null;
    const [year, month, day] = time.split('-').map(Number);
    if (day > STAND_IN_MAX_DAY) return null;
    return new Date(year, month - 1, 1).toLocaleString(locale, { month: 'short' });
  };

  const update = () => {
    const timeScale = chart.timeScale();
    const range = timeScale.getVisibleLogicalRange();
    const width = timeScale.width();
    if (!range || !width) return;
    const barSpacing = width / Math.max(1, range.to - range.from);
    // The library's own label width: (fontSize + 4) * 5 px.
    const labelWidth = (chart.options().layout.fontSize + 4) * 5;
    const next = Math.ceil(labelWidth / barSpacing) >= SPARSE_BARS_PER_LABEL;
    if (next !== sparse) {
      sparse = next;
      // Labels are cached per date; applying options clears that cache.
      timeScale.applyOptions({ tickMarkFormatter });
    }
  };

  chart.timeScale().applyOptions({ tickMarkFormatter });
  chart.timeScale().subscribeVisibleLogicalRangeChange(update);
  chart.timeScale().subscribeSizeChange(update);
}
