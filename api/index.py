import io
import math

import numpy as np
import pandas as pd
import yfinance as yf
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

app = FastAPI(title="YuhuuFinance API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)

XLSX_MEDIA = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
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
        raise HTTPException(status_code=502, detail=f"Could not reach Yahoo Finance: {e}")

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
        "marketTime": _num(info.get("regularMarketTime")),
        "marketState": info.get("marketState"),
        "exchangeTimezone": info.get("exchangeTimezoneName"),
        "options": options,
    }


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
        raise HTTPException(status_code=400, detail=str(e))

    if df.empty:
        return {"data": []}

    df = df.reset_index()
    if "Datetime" in df.columns:
        df["Date"] = df.pop("Datetime").dt.strftime("%Y-%m-%d %H:%M:%S")
    else:
        df["Date"] = df["Date"].dt.strftime("%Y-%m-%d")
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
        raise HTTPException(status_code=400, detail=str(e))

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
        raise HTTPException(status_code=400, detail=str(e))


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
