from fastapi import FastAPI, Query, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
import yfinance as yf
import pandas as pd
import io
import os

app = FastAPI(title="YuhuuFinance API")

# Setup CORS just in case
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



@app.get("/api/info/{ticker}")
def get_ticker_info(ticker: str):
    try:
        stock = yf.Ticker(ticker)
        info = stock.info
        # Some tickers might not return info properly, handle safely
        name = info.get("shortName", ticker.upper())
        currency = info.get("currency", "")
        sector = info.get("sector", "Unknown Sector")
        return {
            "ticker": ticker.upper(),
            "name": name,
            "currency": currency,
            "sector": sector,
            "currentPrice": info.get("currentPrice", "N/A"),
            "regularMarketOpen": info.get("regularMarketOpen", "N/A"),
            "regularMarketDayHigh": info.get("regularMarketDayHigh", "N/A"),
            "regularMarketDayLow": info.get("regularMarketDayLow", "N/A"),
            "volume": info.get("volume", "N/A"),
            "longBusinessSummary": info.get("longBusinessSummary", ""),
            "longName": info.get("longName", name),
            "options": list(stock.options) if stock.options else [],
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/api/data")
def get_historical_data(
    ticker: str = Query(..., description="Ticker symbol"),
    period: str = Query("1mo", description="Time period (1d, 5d, 1mo, 3mo, 6mo, 1y, 2y, 5y, 10y, ytd, max)"),
    start: str = Query(None, description="Start date YYYY-MM-DD"),
    end: str = Query(None, description="End date YYYY-MM-DD")
):
    try:
        stock = yf.Ticker(ticker)
        
        # If start and end are provided, they take precedence over period
        if start and end:
            df = stock.history(start=start, end=end)
        else:
            df = stock.history(period=period)
            
        if df.empty:
            return {"data": []}

        # Reset index to make Date a column and convert it to string format
        df.reset_index(inplace=True)
        # Format date properly
        if 'Date' in df.columns:
            df['Date'] = df['Date'].dt.strftime('%Y-%m-%d')
        elif 'Datetime' in df.columns:
            df['Date'] = df['Datetime'].dt.strftime('%Y-%m-%d %H:%M:%S')
            
        # Convert dataframe to dictionary
        data = df.to_dict(orient="records")
        return {"data": data}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/api/download")
def download_data(
    ticker: str = Query(..., description="Ticker symbol"),
    period: str = Query("1mo", description="Time period"),
    start: str = Query(None, description="Start date YYYY-MM-DD"),
    end: str = Query(None, description="End date YYYY-MM-DD"),
    format: str = Query("csv", description="Download format: csv or excel")
):
    try:
        stock = yf.Ticker(ticker)
        
        if start and end:
            df = stock.history(start=start, end=end)
        else:
            df = stock.history(period=period)
            
        if df.empty:
            raise HTTPException(status_code=404, detail="No data found for the given parameters.")

        df.reset_index(inplace=True)
        # Simplify datetime column for excel/csv
        if 'Date' in df.columns:
             df['Date'] = df['Date'].dt.tz_localize(None)
        elif 'Datetime' in df.columns:
             df['Datetime'] = df['Datetime'].dt.tz_localize(None)

        if format.lower() == "excel":
            stream = io.BytesIO()
            with pd.ExcelWriter(stream, engine='openpyxl') as writer:
                df.to_excel(writer, index=False, sheet_name="Data")
            stream.seek(0)
            filename = f"{ticker}_data.xlsx"
            headers = {
                'Content-Disposition': f'attachment; filename="{filename}"'
            }
            return StreamingResponse(stream, headers=headers, media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        else:
            # Default to CSV
            stream = io.StringIO()
            df.to_csv(stream, index=False)
            response = iter([stream.getvalue()])
            filename = f"{ticker}_data.csv"
            headers = {
                'Content-Disposition': f'attachment; filename="{filename}"'
            }
            return StreamingResponse(response, headers=headers, media_type="text/csv")

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/api/options_data")
def get_options_data(
    ticker: str = Query(..., description="Ticker symbol"),
    date: str = Query(..., description="Options expiration date YYYY-MM-DD")
):
    try:
        stock = yf.Ticker(ticker)
        opt = stock.option_chain(date)
        
        calls = opt.calls.copy()
        puts = opt.puts.copy()
        
        # Convert datetime to string for JSON serialization
        for df in [calls, puts]:
            if 'lastTradeDate' in df.columns:
                df['lastTradeDate'] = df['lastTradeDate'].dt.strftime('%Y-%m-%d %H:%M:%S')
                
        # Fill NaN with None for valid JSON
        import numpy as np
        calls.replace({np.nan: None}, inplace=True)
        puts.replace({np.nan: None}, inplace=True)
        
        return {
            "calls": calls.to_dict(orient="records"),
            "puts": puts.to_dict(orient="records")
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/api/options_download")
def download_options_data(
    ticker: str = Query(..., description="Ticker symbol"),
    date: str = Query(..., description="Options expiration date YYYY-MM-DD"),
    format: str = Query("excel", description="Download format: csv or excel"),
    type: str = Query("both", description="Download type: both, calls, puts")
):
    try:
        stock = yf.Ticker(ticker)
        opt = stock.option_chain(date)
        
        calls = opt.calls.copy() if type in ["both", "calls"] else pd.DataFrame()
        puts = opt.puts.copy() if type in ["both", "puts"] else pd.DataFrame()
        
        # Simplify datetime columns if any
        for df in [calls, puts]:
            if not df.empty and 'lastTradeDate' in df.columns:
                df['lastTradeDate'] = df['lastTradeDate'].dt.tz_localize(None)

        if format.lower() == "excel":
            stream = io.BytesIO()
            with pd.ExcelWriter(stream, engine='openpyxl') as writer:
                if type in ["both", "calls"]:
                    calls.to_excel(writer, index=False, sheet_name="Calls")
                if type in ["both", "puts"]:
                    puts.to_excel(writer, index=False, sheet_name="Puts")
            stream.seek(0)
            filename = f"{ticker}_options_{date}.xlsx"
            if type == "calls": filename = f"{ticker}_calls_{date}.xlsx"
            if type == "puts": filename = f"{ticker}_puts_{date}.xlsx"
            
            headers = {
                'Content-Disposition': f'attachment; filename="{filename}"'
            }
            return StreamingResponse(stream, headers=headers, media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        else:
            if type == "both":
                calls_df = calls.copy()
                calls_df['OptionType'] = 'Call'
                puts_df = puts.copy()
                puts_df['OptionType'] = 'Put'
                combined_df = pd.concat([calls_df, puts_df], ignore_index=True)
                export_df = combined_df
                filename = f"{ticker}_options_{date}.csv"
            elif type == "calls":
                export_df = calls
                filename = f"{ticker}_calls_{date}.csv"
            else:
                export_df = puts
                filename = f"{ticker}_puts_{date}.csv"
                
            stream = io.StringIO()
            export_df.to_csv(stream, index=False)
            response = iter([stream.getvalue()])
            headers = {
                'Content-Disposition': f'attachment; filename="{filename}"'
            }
            return StreamingResponse(response, headers=headers, media_type="text/csv")
            
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
