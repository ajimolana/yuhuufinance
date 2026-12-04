# YuhuuFinance

Download price history for any stock, IDX and global, to Excel or CSV, for any date range. You can also see its chart and key numbers, keep a watchlist, and compare stocks. Data from Yahoo Finance (`yfinance`).

**Live:** https://yuhuufinance.vercel.app

## Features

- **Search as you type**: type a company name or code. Indonesian stocks come first, and everyday names work too: `bca`, `bri`, `mandiri`, `telkom`, `ihsg`…
- **Paste a Yahoo Finance link**: a `finance.yahoo.com` quote, history or options URL opens the same stock, dates and tab.
- **Price chart**: line or candles, with volume and a 50-day average. In line mode the chart is green above the period's starting price and red below it.
  Periods: 5D, 1M, 6M, YTD, 1Y, 5Y, Max, or your own dates.
- **Key numbers**: previous close, open, day range, 52-week range, volume, market cap, P/E, EPS, dividend yield and the analysts' 1-year target. Tap any label for a one-line explanation. A status line says when the price is from, e.g. "At close: 4:00 PM EST."
- **Watchlist**: star a stock to keep it on the home page with today's price, move and a one-month sparkline. Saved on the device, no account needed.
- **Markets today**: IHSG, S&P 500, Nasdaq, USD/IDR and Bitcoin on the home page, refreshed every minute.
- **Compare**: up to 4 stocks on one chart, each shown as % change from the start of the period.
- **Downloads**: price history for any period or date range, and option chains (calls, puts or both), as Excel (`.xlsx`) or CSV.
- **Light and dark mode**, and a layout that works from phones to wide screens.
- **Install as an app**: on iPhone, Share → Add to Home Screen; on Android or desktop Chrome, Install app. It opens full screen with its own icon.
- **Fast by design**: a stock opens with its price and two years of history (a few KB), and the full history loads in the background. Suggestions start loading when you hover them, API responses are gzipped and cached at Vercel's edge (a day for past date ranges, a minute for live prices), and Back returns to where you were on the page.
- Shareable URLs: `?ticker=BBCA.JK`, `?ticker=AAPL&start=2026-01-01&end=2026-06-30`, `?ticker=AAPL&tab=options`, `?q=bank`, `?compare=BBCA.JK,BBRI.JK`.

## Local development

### Prerequisites

- Node.js 20.19+ (Vite 8)
- Python 3.12+ (numpy 2.5)

### Setup

1. Install the frontend dependencies:
   ```bash
   npm install
   ```
2. Install the backend dependencies (a virtual environment is recommended):
   ```bash
   python -m venv .venv
   .venv/Scripts/activate      # Windows; on macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   ```
3. Run the backend:
   ```bash
   uvicorn api.index:app --reload --port 8000
   ```
4. Run the frontend in a second terminal:
   ```bash
   npm run dev
   ```
   Open the address it prints (usually http://localhost:5173).
   The dev server proxies `/api` requests to the backend on port 8000.

Or start both in one terminal with `npm run dev:all` (activate the virtual environment first, so `uvicorn` is found).

Other scripts: `npm run build` for a production build, and `npm run lint` for ESLint.

## API

| Endpoint | What it returns |
| --- | --- |
| `GET /api/search?q=` | Up to 8 matching symbols, IDX first |
| `GET /api/info/{ticker}` | Name, price, key numbers, market status, option expiry dates |
| `GET /api/quotes?symbols=A,B` | Price, today's change and a month of closes for up to 20 symbols (cached 60 s) |
| `GET /api/data?ticker=&period=` or `&start=&end=` | Daily price history (end date included) |
| `GET /api/download?ticker=&period=&format=csv\|excel` | Price history file |
| `GET /api/options_data?ticker=&date=` | Calls and puts for one expiry date |
| `GET /api/options_download?ticker=&date=&format=&type=both\|calls\|puts` | Option chain file |

## Project layout

```
api/index.py          FastAPI backend (yfinance)
src/App.jsx           routing, theme, loading
src/components/       pages: Home, SearchResults, StockView, Compare
                      parts: SearchBox, PriceChart, CompareChart, HistoryTable,
                      OptionsPanel, DownloadDialog, WatchlistPanel, MarketOverview,
                      Sparkline, TopProgress, DirIcon, Logo
src/lib/              api, format, periods, watchlist, useQuotes, scroll, logoPaths
src/index.css         all styles, light and dark theme tokens
public/               app icons and manifest.webmanifest
```

## Deployment

The repository is connected to Vercel: every push to `main` deploys to https://yuhuufinance.vercel.app.
`vercel.json` routes `/api/*` to `api/index.py`, which runs as a Python serverless function; everything else is the built React app.

To deploy a copy of your own: import the repository in the [Vercel dashboard](https://vercel.com/dashboard) (**Add New > Project**) and keep the default settings.

## Disclaimer

Data comes from Yahoo Finance through the unofficial `yfinance` library and may be delayed. It is for information only, not investment advice.

## License

The code is under the [MIT License](LICENSE). The price data belongs to Yahoo Finance and its providers, not to this project; see the disclaimer above.
