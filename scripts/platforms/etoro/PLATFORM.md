# eToro Platform

> **Code migrated to TypeScript.** See `packages/etoro/` (`@arpabox/etoro`).
> Original Python source preserved in `legacy/etoro/`.

## Purpose

Live trading integration with eToro's REST API. Supports demo/real accounts, backtesting with live market data.

## This Folder

This folder now contains **config files only**:

| File | Contents |
|---|---|
| `config/.env` | `ETORO_API_KEY`, `ETORO_USER_KEY_DEMO`, `ETORO_USER_KEY_REAL` |
| `config/.env.example` | Template for credentials |
| `config/instruments.json` | Symbol mappings: name → `instrument_id`, `point_value`, `type` |
| `config/parameters.json` | Strategy params, session windows, agent config, backtest config |

## TypeScript Package (`packages/etoro/`)

- REST client (`httpx` → `fetch`), WebSocket, rate limiter
- Instrument cache, order/position managers
- Backtest data downloader
- Depends on `@arpabox/core`

## Key Details

- **Auth**: `x-api-key` + `x-user-key` + `x-request-id` headers
- **Rate limiting**: sliding window (60 GET/60s, 20 WRITE/60s)
- **Instrument resolution**: symbols must be resolved to numeric IDs before trading
- **Candle cache**: `logs/etoro/cache/candles/`
