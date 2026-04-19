# TradingView Platform

> **Code migrated to TypeScript.** See `packages/tradingview/` (`@arpabox/tradingview`).
> Original Python source preserved in `legacy/tradingview/`.

## Purpose

Analysis, scanning, and backtesting tool using Yahoo Finance data. **No live trading** — pure analysis and historical simulation. No broker credentials needed.

## TypeScript Package (`packages/tradingview/`)

- Yahoo Finance data fetcher (via `yahoo-finance2`)
- Analyzer, scanner, backtester
- CLI commands via Commander
- Depends on `@arpabox/core`

## Key Details

- **Data source**: Yahoo Finance (no API key needed)
- **Symbol mapping**: GOLD → GC=F, BTC → BTC-USD, EURUSD → EURUSD=X, etc.
- **No execution layer**: analysis-only platform, no order/position management
- **Backtest output**: `logs/tradingview/backtest/{timestamp}/`
