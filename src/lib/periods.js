import { format, parseISO, subDays, subMonths, subYears, startOfYear, isBefore } from 'date-fns';

export const PRESETS = [
  { id: '5D', label: '5D', title: 'Last 5 days' },
  { id: '1M', label: '1M', title: 'Last month' },
  { id: '6M', label: '6M', title: 'Last 6 months' },
  { id: 'YTD', label: 'YTD', title: 'Since 1 January' },
  { id: '1Y', label: '1Y', title: 'Last year' },
  { id: '5Y', label: '5Y', title: 'Last 5 years' },
  { id: 'MAX', label: 'Max', title: 'All available history' },
];

const fmt = (d) => format(d, 'yyyy-MM-dd');

/** Start/end dates (YYYY-MM-DD) for a preset, clamped to the data's first date. */
export function presetRange(id, firstDate, lastDate) {
  const last = parseISO(lastDate);
  const first = parseISO(firstDate);
  let start;
  switch (id) {
    case '5D': start = subDays(last, 7); break;
    case '1M': start = subMonths(last, 1); break;
    case '6M': start = subMonths(last, 6); break;
    case 'YTD': start = startOfYear(last); break;
    case '1Y': start = subYears(last, 1); break;
    case '5Y': start = subYears(last, 5); break;
    default: start = first;
  }
  if (isBefore(start, first)) start = first;
  return { start: fmt(start), end: lastDate };
}

export function presetTitle(id) {
  return PRESETS.find((p) => p.id === id)?.title;
}
