# MetaTrader 5 Platform

## Purpose

Trading integration with local MT5 terminal via the official `MetaTrader5` Python package (COM/RPC). Supports demo/real accounts and backtesting.

**This is a full trading platform** — connects to your locally installed MT5, reads account state, and places/manages orders.

---

## What's Platform-Specific

| Component | What it does | Why it's here (not in core) |
|---|---|---|
| `lib/mt5_client.py` | Async wrapper around `MetaTrader5` Python package | MT5-specific COM/RPC calls, timeframe enums, trade request format |
| `execution/order_manager.py` | Sends market/limit/cancel orders to MT5 | Builds `mt5.TradeRequest` structs, uses `MAGIC_NUMBER = 202604` |
| `execution/position_manager.py` | Modifies SL, closes positions, reads tick for exit price | Uses MT5's `order_send()` with opposite direction to close |
| `backtest/data_downloader.py` | Downloads candles via `mt5.copy_rates_from_pos()` | MT5-specific data format |

## What Comes From Shared Core (`arpabox.*`)

Same as eToro:
- `ArpaBoxAgentBase` — agent loop
- `OrderManagerBase` / `PositionManagerBase` — abstract execution
- `PortfolioTracker` — capital/risk tracking
- `Safeguards` — pre-trade checks
- `StructuredLogger` — logging
- `run_backtest_pipeline()` — backtest engine
- Strategy engines, data types, config models

---

## CLI Commands

```
python -m tools bot backtest    # offline backtest
python -m tools bot demo        # trade in demo account
python -m tools bot real        # trade in real account

python -m tools agent analyze   # analyze only
python -m tools agent backtest  # backtest + LLM
python -m tools agent demo      # demo trading + LLM
python -m tools agent real      # real trading + LLM
```

Same options as eToro: `--period`, `--count`, `--risk-pct`, `--capital`, `--max-trades`, `--session`, `--symbol`, `--engine`

---

## Configuration

| File | Contents |
|---|---|
| `config/.env` | `MT5_ACCOUNT`, `MT5_PASSWORD`, `MT5_SERVER`, `MT5_PATH`, `LLM_BASE_URL`, `LLM_MODEL` |
| `config/parameters.json` | Strategy params, session windows, agent config, `mt5` block (account/password/server/path), backtest config |
| `config/instruments.json` | Symbol list with `description` and `point_value` (no numeric IDs — MT5 uses ticker strings directly) |

---

## Architecture

```
tools/
├── __main__.py          # entry point (python -m tools)
├── main.py              # ArpaBoxAgent + CLI dispatcher
├── config.py            # loads .env + parameters.json
├── lib/
│   └── mt5_client.py        # MetaTrader5 package wrapper (async via to_thread)
├── execution/
│   ├── order_manager.py     # extends OrderManagerBase, MAGIC_NUMBER = 202604
│   └── position_manager.py  # extends PositionManagerBase
└── backtest/
    └── data_downloader.py   # fetch + parse MT5 candles
```

---

## Dependencies

```
MetaTrader5>=5.0.45  # official MT5 Python package
httpx>=0.27          # for LLM bridge
pydantic>=2.0        # config models
python-dotenv>=1.0   # .env loading
numpy>=1.26          # numerics
```

---

## Key Differences from eToro

| Aspect | eToro | MetaTrader 5 |
|---|---|---|
| **Connection** | Remote REST API + WebSocket | Local COM/RPC to MT5 terminal |
| **Auth** | API key + user key | Account + password + server |
| **Symbol IDs** | Numeric `instrument_id` | Standard ticker strings (XAUUSD, EURUSD) |
| **Rate limiting** | Required (60 GET/60s) | Not needed (local calls) |
| **Async strategy** | Native async httpx | `asyncio.to_thread()` wrapping sync calls |
| **Account sync** | Manual capital config | Reads real balance from `get_account_info()` on init |
| **MAGIC_NUMBER** | N/A | `202604` — shared between EA and Python bot |

---

## Key Details

- **MAGIC_NUMBER = 202604**: Tags all orders from the Python bot, shared with MQL5 Expert Advisor
- **Account balance sync**: On init, reads actual account balance from MT5 terminal and updates `PortfolioTracker`
- **Timeframe mapping**: Translates ArpaBox periods (OneMinute, OneHour, etc.) to MT5 enums (M1, H1, etc.)
- **Trade requests**: Uses MT5's `TradeRequest` dict format with `action`, `type`, `symbol`, `volume`, `sl`, `deviation`, `magic`
- **Closing positions**: Sends opposite order (BUY to close SELL, SELL to close BUY) — MT5's hedging close method
