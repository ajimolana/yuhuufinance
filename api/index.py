import io
import math
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd
import yfinance as yf
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import StreamingResponse

app = FastAPI(title="YuhuuFinance API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)
# Price history JSON is large (a few MB for "max"); gzip shrinks it about 5x.
app.add_middleware(GZipMiddleware, minimum_size=1000)

# Cache-Control for the Vercel CDN. Browsers always revalidate (max-age=0); the CDN keeps a copy
# for s-maxage seconds and may serve it stale while it refetches. Errors are never cached.
LIVE_CACHE = "public, max-age=0, s-maxage=60, stale-while-revalidate=300"
PAST_CACHE = "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800"
CACHE_BY_PATH = {
    "/api/search": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    "/api/quotes": "public, max-age=0, s-maxage=60, stale-while-revalidate=120",
}


def _is_past(end: str | None) -> bool:
    """True when a date range ends before yesterday (UTC), so its prices can no longer change."""
    if not end:
        return False
    try:
        end_day = pd.Timestamp(end).normalize()
    except ValueError:
        return False
    return end_day < pd.Timestamp.now(tz="UTC").tz_localize(None).normalize() - pd.Timedelta(days=1)


@app.middleware("http")
async def cache_headers(request, call_next):
    response = await call_next(request)
    path = request.url.path
    if request.method != "GET" or not path.startswith("/api/"):
        return response
    if response.status_code >= 400:
        response.headers["Cache-Control"] = "no-store"
    elif path in CACHE_BY_PATH:
        response.headers["Cache-Control"] = CACHE_BY_PATH[path]
    elif path in ("/api/data", "/api/download"):
        params = request.query_params
        past = params.get("start") and _is_past(params.get("end"))
        response.headers["Cache-Control"] = PAST_CACHE if past else LIVE_CACHE
    else:
        response.headers["Cache-Control"] = LIVE_CACHE
    return response


XLSX_MEDIA = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
CHART_COLUMNS = ["Date", "Open", "High", "Low", "Close", "Volume"]
SEARCH_TYPES = {"EQUITY", "ETF", "INDEX", "MUTUALFUND", "CURRENCY", "CRYPTOCURRENCY"}


def _num(value):
    """Return a JSON-safe number, or None for missing/NaN values."""
    if value is None:
        return None
    try:
        f = float(value)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(f) or math.isinf(f) else value


def _history(ticker: str, period: str, start: str | None, end: str | None) -> pd.DataFrame:
    stock = yf.Ticker(ticker)
    if start and end:
        # Yahoo treats `end` as exclusive; users expect the end date to be included.
        end_inclusive = (pd.Timestamp(end) + pd.Timedelta(days=1)).strftime("%Y-%m-%d")
        return stock.history(start=start, end=end_inclusive)
    return stock.history(period=period)


# Shown to people as is, so plain words only: never the raw exception text.
_PRICES_ERROR = "Couldn't load prices for {ticker}. Check the dates, or try again in a minute."


def _file_response(df_by_sheet: dict, fmt: str, basename: str):
    """Stream one or more dataframes as .xlsx (one sheet each) or a single .csv."""
    if fmt.lower() == "excel":
        stream = io.BytesIO()
        with pd.ExcelWriter(stream, engine="openpyxl") as writer:
            for sheet, df in df_by_sheet.items():
                df.to_excel(writer, index=False, sheet_name=sheet)
        stream.seek(0)
        headers = {"Content-Disposition": f'attachment; filename="{basename}.xlsx"'}
        return StreamingResponse(stream, headers=headers, media_type=XLSX_MEDIA)

    df = next(iter(df_by_sheet.values()))
    headers = {"Content-Disposition": f'attachment; filename="{basename}.csv"'}
    return StreamingResponse(iter([df.to_csv(index=False)]), headers=headers, media_type="text/csv")


# Everyday names Indonesians use that Yahoo's search does not know (it returns
# nothing for "bca" or US stocks for "bri").
IDX_ALIASES = {
    "BCA": ("BBCA.JK", "Bank Central Asia Tbk"),
    "BRI": ("BBRI.JK", "Bank Rakyat Indonesia (Persero) Tbk"),
    "BNI": ("BBNI.JK", "Bank Negara Indonesia (Persero) Tbk"),
    "MANDIRI": ("BMRI.JK", "Bank Mandiri (Persero) Tbk"),
    "BSI": ("BRIS.JK", "Bank Syariah Indonesia Tbk"),
    "TELKOM": ("TLKM.JK", "Telkom Indonesia (Persero) Tbk"),
    "ASTRA": ("ASII.JK", "Astra International Tbk"),
    "UNILEVER": ("UNVR.JK", "Unilever Indonesia Tbk"),
    "INDOFOOD": ("INDF.JK", "Indofood Sukses Makmur Tbk"),
    "GOTO": ("GOTO.JK", "GoTo Gojek Tokopedia Tbk"),
    "GOJEK": ("GOTO.JK", "GoTo Gojek Tokopedia Tbk"),
    "TOKOPEDIA": ("GOTO.JK", "GoTo Gojek Tokopedia Tbk"),
    "ANTAM": ("ANTM.JK", "Aneka Tambang Tbk"),
    "IHSG": ("^JKSE", "IDX Composite (IHSG)"),
}


def _rank(item: dict, q: str) -> int:
    """Lower is better: IDX code match, exact symbol, other IDX, rest."""
    sym = item["symbol"].upper()
    is_idx = sym.endswith(".JK")
    if is_idx and sym.split(".")[0] == q:
        return 0
    if sym == q:
        return 1
    return 2 if is_idx else 3


@app.get("/api/search")
def search_symbols(q: str = Query(..., min_length=1, max_length=60)):
    query = q.strip().upper()
    try:
        quotes = yf.Search(q, max_results=10, news_count=0).quotes
    except Exception:
        quotes = []

    items = [
        {
            "symbol": r.get("symbol"),
            "name": r.get("shortname") or r.get("longname") or r.get("symbol"),
            "exchange": r.get("exchDisp") or r.get("exchange") or "",
            "type": r.get("quoteType"),
        }
        for r in quotes
        if r.get("symbol") and r.get("quoteType") in SEARCH_TYPES
    ]
    items.sort(key=lambda it: _rank(it, query))

    alias = IDX_ALIASES.get(query)
    if alias:
        symbol, name = alias
        items = [it for it in items if it["symbol"] != symbol]
        exchange = "Jakarta" if symbol.endswith(".JK") else "IDX"
        quote_type = "INDEX" if symbol.startswith("^") else "EQUITY"
        items.insert(0, {"symbol": symbol, "name": name, "exchange": exchange, "type": quote_type, "alias": True})

    return {"results": items[:8]}


@app.get("/api/info/{ticker}")
def get_ticker_info(ticker: str):
    try:
        stock = yf.Ticker(ticker)
        info = stock.info or {}
    except Exception as e:
        raise HTTPException(status_code=502, detail="Couldn't reach Yahoo Finance. Try again in a minute.") from e

    price = info.get("currentPrice") or info.get("regularMarketPrice")
    name = info.get("shortName") or info.get("longName")
    if price is None and not name:
        raise HTTPException(
            status_code=404,
            detail=f'We couldn\'t find "{ticker.upper()}". Check the code, or try the company name.',
        )

    try:
        options = list(stock.options or [])
    except Exception:
        options = []

    return {
        "ticker": ticker.upper(),
        "name": name or ticker.upper(),
        "longName": info.get("longName") or name or ticker.upper(),
        "quoteType": info.get("quoteType"),
        "exchange": info.get("fullExchangeName") or info.get("exchange") or "",
        "currency": info.get("currency", ""),
        "sector": info.get("sector"),
        "industry": info.get("industry"),
        "currentPrice": _num(price),
        "previousClose": _num(info.get("regularMarketPreviousClose") or info.get("previousClose")),
        "regularMarketOpen": _num(info.get("regularMarketOpen")),
        "regularMarketDayHigh": _num(info.get("regularMarketDayHigh")),
        "regularMarketDayLow": _num(info.get("regularMarketDayLow")),
        "fiftyTwoWeekHigh": _num(info.get("fiftyTwoWeekHigh")),
        "fiftyTwoWeekLow": _num(info.get("fiftyTwoWeekLow")),
        "volume": _num(info.get("volume") or info.get("regularMarketVolume")),
        "marketCap": _num(info.get("marketCap")),
        "longBusinessSummary": info.get("longBusinessSummary", ""),
        "website": info.get("website"),
        # Valuation, for stocks only (None for indexes, currencies, crypto).
        "trailingPE": _num(info.get("trailingPE")),
        "trailingEps": _num(info.get("trailingEps")),
        # yfinance gives dividendYield already as a percentage (0.31 means 0.31 %).
        "dividendYield": _num(info.get("dividendYield")),
        "targetMeanPrice": _num(info.get("targetMeanPrice")),
        "marketTime": _num(info.get("regularMarketTime")),
        "marketState": info.get("marketState"),
        "exchangeTimezone": info.get("exchangeTimezoneName"),
        "options": options,
    }


# Small quotes for lists (watchlist, market overview): last price, change vs the day before,
# and a month of closes for a sparkline. Kept for a minute so the home page stays quick.
QUOTE_TTL = 60
_quote_cache: dict[str, tuple[float, dict]] = {}


def _quote(symbol: str) -> dict:
    hit = _quote_cache.get(symbol)
    if hit and time.time() - hit[0] < QUOTE_TTL:
        return hit[1]
    stock = yf.Ticker(symbol)
    try:
        closes = stock.history(period="1mo")["Close"].dropna()
    except Exception:
        closes = pd.Series(dtype=float)
    # Price and previous close from the quote itself, as on the stock page. Daily bars can have
    # gaps (Yahoo sometimes skips a day), so "last bar vs the one before" is only a fallback.
    try:
        info = stock.info or {}
    except Exception:
        info = {}
    price = _num(info.get("regularMarketPrice") or info.get("currentPrice"))
    prev = _num(info.get("regularMarketPreviousClose") or info.get("previousClose"))
    if price is None and not closes.empty:
        price = float(closes.iloc[-1])
    if prev is None and len(closes) > 1:
        prev = float(closes.iloc[-2])

    if price is None:
        out = {"symbol": symbol, "price": None}
    else:
        price = float(price)
        out = {
            "symbol": symbol,
            "price": round(price, 4),
            "change": round(price - prev, 4) if prev else None,
            "changePct": round((price - prev) / prev * 100, 4) if prev else None,
            "spark": [round(float(v), 4) for v in closes.tolist()],
        }
    _quote_cache[symbol] = (time.time(), out)
    return out


@app.get("/api/quotes")
def get_quotes(symbols: str = Query(..., description="Comma-separated, at most 20")):
    wanted = list(dict.fromkeys(s.strip().upper() for s in symbols.split(",") if s.strip()))[:20]
    if not wanted:
        return {"quotes": []}
    with ThreadPoolExecutor(max_workers=8) as pool:
        return {"quotes": list(pool.map(_quote, wanted))}


@app.get("/api/data")
def get_historical_data(
    ticker: str = Query(..., description="Ticker symbol"),
    period: str = Query("1mo", description="1d, 5d, 1mo, 3mo, 6mo, 1y, 2y, 5y, 10y, ytd, max"),
    start: str = Query(None, description="Start date YYYY-MM-DD"),
    end: str = Query(None, description="End date YYYY-MM-DD"),
):
    try:
        df = _history(ticker, period, start, end)
    except Exception as e:
        raise HTTPException(status_code=502, detail=_PRICES_ERROR.format(ticker=ticker.upper())) from e

    if df.empty:
        return {"data": []}

    df = df.reset_index()
    if "Datetime" in df.columns:
        df["Date"] = df.pop("Datetime").dt.strftime("%Y-%m-%d %H:%M:%S")
    else:
        df["Date"] = df["Date"].dt.strftime("%Y-%m-%d")
    # Only what the chart and table show, rounded: keeps the payload small.
    df = df[[c for c in CHART_COLUMNS if c in df.columns]].round(4)
    df = df.replace({np.nan: None})
    return {"data": df.to_dict(orient="records")}


@app.get("/api/download")
def download_data(
    ticker: str = Query(..., description="Ticker symbol"),
    period: str = Query("1mo", description="Time period"),
    start: str = Query(None, description="Start date YYYY-MM-DD"),
    end: str = Query(None, description="End date YYYY-MM-DD"),
    format: str = Query("csv", description="csv or excel"),
):
    try:
        df = _history(ticker, period, start, end)
    except Exception as e:
        raise HTTPException(status_code=502, detail=_PRICES_ERROR.format(ticker=ticker.upper())) from e

    if df.empty:
        raise HTTPException(status_code=404, detail="No data found for this stock and date range.")

    df = df.reset_index()
    for col in ("Date", "Datetime"):
        if col in df.columns:
            df[col] = df[col].dt.tz_localize(None)

    suffix = f"_{start}_to_{end}" if start and end else ""
    return _file_response({"Data": df}, format, f"{ticker.upper()}_prices{suffix}")


def _option_chain(ticker: str, date: str):
    try:
        return yf.Ticker(ticker).option_chain(date)
    except Exception as e:
        detail = f"Couldn't load {ticker.upper()} options for {date}. Pick another date or try again."
        raise HTTPException(status_code=502, detail=detail) from e


@app.get("/api/options_data")
def get_options_data(
    ticker: str = Query(..., description="Ticker symbol"),
    date: str = Query(..., description="Options expiration date YYYY-MM-DD"),
):
    opt = _option_chain(ticker, date)
    out = {}
    for key, df in (("calls", opt.calls.copy()), ("puts", opt.puts.copy())):
        if "lastTradeDate" in df.columns:
            df["lastTradeDate"] = df["lastTradeDate"].dt.strftime("%Y-%m-%d %H:%M:%S")
        out[key] = df.replace({np.nan: None}).to_dict(orient="records")
    return out


@app.get("/api/options_download")
def download_options_data(
    ticker: str = Query(..., description="Ticker symbol"),
    date: str = Query(..., description="Options expiration date YYYY-MM-DD"),
    format: str = Query("excel", description="csv or excel"),
    type: str = Query("both", description="both, calls or puts"),
):
    if type not in ("both", "calls", "puts"):
        raise HTTPException(status_code=400, detail="type must be both, calls or puts")

    opt = _option_chain(ticker, date)
    frames = {}
    if type in ("both", "calls"):
        frames["Calls"] = opt.calls.copy()
    if type in ("both", "puts"):
        frames["Puts"] = opt.puts.copy()
    for df in frames.values():
        if "lastTradeDate" in df.columns:
            df["lastTradeDate"] = df["lastTradeDate"].dt.tz_localize(None)

    label = "options" if type == "both" else type
    basename = f"{ticker.upper()}_{label}_{date}"

    if format.lower() != "excel" and type == "both":
        combined = pd.concat(
            [frames["Calls"].assign(OptionType="Call"), frames["Puts"].assign(OptionType="Put")],
            ignore_index=True,
        )
        frames = {"Options": combined}

    return _file_response(frames, format, basename)
