# YummyFinance

A high-performance, professional-grade web application to search and download historical stock market data powered by Yahoo Finance (`yfinance`). 
This project features a modern React frontend (built with Vite) and a robust FastAPI backend. It's fully configured for deployment on **Vercel**.

## Features

- **Professional Charting**: Visualize price history with TradingView's Lightweight Charts.
- **Easy Data Extraction**: One-click download buttons for exporting historical data to CSV or Excel.
- **Real-Time Info**: View current price, daily high/low, trading volume, and sector information.
- **Premium UI/UX**: Dark mode default with glassmorphism panels and highly responsive design.

## Local Development

### Prerequisites
- Node.js (v16+)
- Python (3.8+)

### Setup

1. **Install Frontend Dependencies:**
   ```bash
   npm install
   ```

2. **Install Backend Dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Run Backend (FastAPI):**
   ```bash
   uvicorn api.index:app --reload --port 8000
   ```

4. **Run Frontend (Vite):**
   ```bash
   npm run dev
   ```
   *The Vite dev server will automatically proxy `/api` requests to your FastAPI backend.*

## Deploying to Vercel

This repository is structured and configured to be deployed directly to Vercel with zero configuration required, thanks to `vercel.json` and the `@vercel/python` builder.

1. Push your code to a GitHub repository.
2. Go to your [Vercel Dashboard](https://vercel.com/dashboard) and click **Add New > Project**.
3. Import your GitHub repository.
4. Leave the default settings (Vercel will detect Vite and the Python API automatically).
5. Click **Deploy**.

Vercel will host the React static files globally and deploy the FastAPI application as Serverless Functions.
