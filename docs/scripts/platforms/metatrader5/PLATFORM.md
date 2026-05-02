# MetaTrader 5 Platform

> **Code migrated to TypeScript.** See `packages/metatrader5/` (`@arpabox/metatrader5`).
> Original Python source preserved in `legacy/metatrader5/`.
> **Python micro-service** for MT5 SDK kept at `scripts/platforms/metatrader5/bridge/`.

## Purpose

Trading integration with local MT5 terminal. The MT5 Python SDK requires Python, so a FastAPI micro-service bridges TS ↔ MT5.

## This Folder

| Path | Contents |
|---|---|
| `config/.env.example` | `MT5_ACCOUNT`, `MT5_PASSWORD`, `MT5_SERVER`, `MT5_PATH` |
| `config/instruments.json` | Symbol list with `description` and `point_value` |
| `config/parameters.json` | Strategy params, session windows, agent config, MT5 block |
| `bridge/` | Python FastAPI micro-service wrapping MT5 SDK (port 8510) |

## TypeScript Package (`packages/metatrader5/`)

- Bridge client (HTTP calls to Python micro-service on port 8510)
- Order/position managers, data downloader, config
- Depends on `@arpabox/core`

## Key Details

- **MAGIC_NUMBER = 202604**: Tags all orders, shared between EA and TS/Python bot
- **MT5 SDK requires Python**: The `MetaTrader5` package is Windows-only COM/RPC, so a Python FastAPI micro-service wraps it
- **Bridge flow**: TS package → HTTP → Python micro-service → MT5 terminal
- **Timeframe mapping**: ArpaBox periods (OneMinute, OneHour, etc.) → MT5 enums (M1, H1, etc.)
