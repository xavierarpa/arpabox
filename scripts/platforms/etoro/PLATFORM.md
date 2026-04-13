# eToro Platform

## Purpose

Live trading integration with eToro's REST API. Supports demo/real accounts, backtesting with live market data, and optional LLM-enhanced decision making.

**This is a full trading platform** — it can open/close positions, manage orders, and run backtests.

---

## What's Platform-Specific

| Component | What it does | Why it's here (not in core) |
|---|---|---|
| `lib/etoro_client.py` | REST API wrapper (`https://public-api.etoro.com/api/v1`) | eToro-specific endpoints, auth headers, response formats |
| `lib/etoro_ws.py` | WebSocket client (`wss://ws.etoro.com/ws`) | Real-time price streaming, eToro protocol |
| `lib/instrument_cache.py` | Maps symbols → eToro `instrument_id` | eToro uses numeric IDs, not ticker strings |
| `lib/rate_limiter.py` | Sliding-window rate limiter (60 GET/60s, 20 WRITE/60s) | eToro-specific rate limits |
| `execution/order_manager.py` | Sends market/limit orders via eToro API | Translates core `Signal` → eToro `open_order_by_units()` |
| `execution/position_manager.py` | Closes positions, reads exit price | Uses eToro `close_position()` API |
| `backtest/data_downloader.py` | Downloads candles from eToro API | Handles nested response format `{candles: [{candles: [...]}]}` |

## What Comes From Shared Core (`arpabox.*`)

- `ArpaBoxAgentBase` — main agent loop, cycle logic
- `OrderManagerBase` / `PositionManagerBase` — abstract execution interfaces
- `PortfolioTracker` — capital, risk, daily loss tracking
- `Safeguards` — pre-trade validation
- `StructuredLogger` — structured JSON logging
- `run_backtest_pipeline()` — backtest engine, metrics, Monte Carlo
- `StrategyParams`, `SessionParams`, `AgentParams` — configuration
- `BoxEngine`, `BubbleEngine`, `StructureEngine` — strategy engines
- `Signal`, `FragmentedOrder`, `Candle`, `Trend` — data types

---

## CLI Commands

```
python -m tools bot backtest    # offline backtest
python -m tools bot demo        # trade in demo account
python -m tools bot real        # trade in real account

python -m tools agent analyze   # analyze only (no trades)
python -m tools agent backtest  # backtest with LLM commentary
python -m tools agent demo      # trade in demo if LLM approves
python -m tools agent real      # trade in real if LLM approves
```

**Key options**: `--period`, `--count`, `--risk-pct`, `--capital`, `--max-trades`, `--session`, `--no-cache`, `--symbol`, `--engine`

---

## Configuration

| File | Contents |
|---|---|
| `config/.env` | `ETORO_API_KEY`, `ETORO_USER_KEY_DEMO`, `ETORO_USER_KEY_REAL` |
| `config/parameters.json` | Strategy params (fib levels, risk), session windows, agent config (LLM, cycle interval), backtest config |
| `config/instruments.json` | Symbol mappings: name → `instrument_id`, `point_value`, `type` |

---

## Architecture

```
tools/
├── __main__.py          # entry point (python -m tools)
├── main.py              # ArpaBoxAgent + CLI dispatcher
├── config.py            # loads .env + parameters.json
├── lib/
│   ├── etoro_client.py      # REST API (httpx async)
│   ├── etoro_ws.py          # WebSocket (websockets)
│   ├── instrument_cache.py  # symbol → instrument_id
│   └── rate_limiter.py      # 60 GET/60s, 20 WRITE/60s
├── execution/
│   ├── order_manager.py     # extends OrderManagerBase
│   └── position_manager.py  # extends PositionManagerBase
└── backtest/
    └── data_downloader.py   # fetch + parse eToro candles
```

---

## Dependencies

```
httpx>=0.27        # async HTTP
websockets>=13.0   # WebSocket streaming
pydantic>=2.5      # config models
python-dotenv>=1.0 # .env loading
numpy>=1.26        # numerics
```

---

## Key Details

- **Auth**: `x-api-key` + `x-user-key` + `x-request-id` headers
- **Rate limiting**: enforced via sliding window before each API call
- **Instrument resolution**: symbols must be resolved to numeric IDs before trading (`instrument_cache.resolve_all()`)
- **Candle cache**: stored at `logs/etoro/cache/candles/` to avoid re-downloading
- **MAGIC_NUMBER**: not used (eToro doesn't have this concept)
