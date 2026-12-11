<p align="center">
  <img src="public/logo.svg" width="96" alt="YuhuuFinance icon">
</p>

<h1 align="center">YuhuuFinance</h1>

<p align="center">Search and download historical stock market data from Yahoo Finance.</p>

<p align="center">
  <a href="https://yuhuufinance.vercel.app"><img src="https://img.shields.io/badge/Open_web_app-6d28d9?style=for-the-badge&logo=vercel&logoColor=white" height="36" alt="Open web app"></a>
</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-home-dark.png"><img src="docs/screenshot-home.png" width="49%" alt="YuhuuFinance home page with search and today's markets"></picture>
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-stock-dark.png"><img src="docs/screenshot-stock.png" width="49%" alt="YuhuuFinance stock page for the S&amp;P 500 with a one-year price chart"></picture>
</p>

Download price history for any stock, IDX and global, to Excel or CSV, for any date range. You can also see its chart and key numbers, keep a watchlist, and compare stocks. Data from Yahoo Finance (`yfinance`).

## Features

- **Search as you type**: type a company name, the name people use day to day, a brand, or the stock code. Small typos are fine. Indonesian stocks come first.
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
- Shareable URLs: `/stock/{code}/` for a stock (add `?start=&end=` for dates or `?tab=options`), `/?q={text}` for search results, `/?compare={code},{code}` to compare. Old `?ticker=` links still work.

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

`npm run build` also runs `scripts/prerender.mjs`, which writes a page for each popular stock (`dist/stock/<SYMBOL>/index.html`) with its own title and description, plus `dist/sitemap.xml`, so search engines can read them without running the app. To add a stock, add it to the list in that script.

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
api/_search.py        search: Yahoo's results plus a local list of IDX stocks, everyday names and typo help
api/_idx_stocks.py    the IDX list, generated by scripts/build_idx_list.py
src/App.jsx           routing, theme, loading
src/components/       pages: Home, SearchResults, StockView, Compare
                      parts: SearchBox, PriceChart, CompareChart, HistoryTable,
                      OptionsPanel, DownloadDialog, WatchlistPanel, MarketOverview,
                      Sparkline, TopProgress, DirIcon, Logo
src/lib/              api, format, periods, watchlist, useQuotes, scroll, seo, logoPaths
src/index.css         all styles, light and dark theme tokens
public/               app icons, manifest.webmanifest, robots.txt, og-image.png (link preview)
scripts/prerender.mjs pre-renders popular stock pages and the sitemap after the build
scripts/build_idx_list.py  refreshes api/_idx_stocks.py from Yahoo (run it now and then)
```

## Deployment

The repository is connected to Vercel: every push to `main` deploys to https://yuhuufinance.vercel.app.
`vercel.json` routes `/api/*` to `api/index.py`, which runs as a Python serverless function, and sends any `/stock/...` address without a pre-rendered page to the app; everything else is the built React app.

To deploy a copy of your own: import the repository in the [Vercel dashboard](https://vercel.com/dashboard) (**Add New > Project**) and keep the default settings.

## Disclaimer

Data comes from Yahoo Finance through the unofficial `yfinance` library and may be delayed. It is for information only, not investment advice.

## License

The code is under the [MIT License](LICENSE). The price data belongs to Yahoo Finance and its providers, not to this project; see the disclaimer above.
