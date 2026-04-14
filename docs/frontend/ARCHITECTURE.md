# Architecture — ArpaBox Cockpit

## Overview

Cockpit follows a **two-tier architecture**: an Angular SPA frontend communicating with a Python FastAPI backend that bridges directly into the existing ArpaBox core library.

```
┌─────────────────────────────────────────────────────────┐
│                   BROWSER (Angular 21)                  │
│  ┌──────────┬───────────┬──────────┬──────────────────┐ │
│  │Dashboard │ Platforms │ Analysis │ Config / Logs    │ │
│  └────┬─────┴─────┬─────┴────┬─────┴──────┬───────────┘ │
│       │  REST API  │  WebSocket│   REST API │           │
└───────┼────────────┼──────────┼────────────┼───────────┘
        │            │          │            │
┌───────▼────────────▼──────────▼────────────▼───────────┐
│              BACKEND (FastAPI + Uvicorn)                │
│  ┌──────────────────────────────────────────────────┐  │
│  │  API Layer (routers)                             │  │
│  │  /api/dashboard  /api/platforms  /api/analysis   │  │
│  │  /api/backtest   /api/config     /api/logs       │  │
│  │  /ws/live        /ws/signals     /ws/agent       │  │
│  └────────────────────┬─────────────────────────────┘  │
│  ┌────────────────────▼─────────────────────────────┐  │
│  │  Service Layer                                   │  │
│  │  AgentService │ AnalysisService │ BacktestService│  │
│  │  LogService   │ ConfigService   │ PlatformService│  │
│  └────────────────────┬─────────────────────────────┘  │
│  ┌────────────────────▼─────────────────────────────┐  │
│  │  ArpaBox Core (imported as editable package)     │  │
│  │  strategy/ │ execution/ │ analysis/ │ config/    │  │
│  │  logging_arpa/ │ llm_bridge/ │ risk/             │  │
│  └──────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────┐  │
│  │  Platform Clients (direct imports)               │  │
│  │  EtoroClient │ MT5Client │ TradingView tools     │  │
│  └──────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
        │              │              │
    eToro REST API   MT5 Terminal   yfinance
```

---

## Backend (Python FastAPI)

### Why FastAPI?

- ArpaBox core is Python — direct `import arpabox` with zero translation layer
- Native async support (critical for WebSocket streams and MT5/eToro clients)
- Auto-generated OpenAPI docs (Swagger UI for development)
- Pydantic v2 models already used in ArpaBox core — reuse directly

### Module Structure

```
backend/
├── main.py                    # Uvicorn app factory, CORS, lifespan
├── dependencies.py            # Shared DI (config, platform clients)
├── api/
│   ├── __init__.py
│   ├── dashboard.py           # GET /dashboard/summary, /dashboard/pnl
│   ├── platforms.py           # Platform CRUD, agent start/stop
│   ├── analysis.py            # Symbol analysis, scanning
│   ├── backtest.py            # Run/list backtests, results
│   ├── signals.py             # Signal history, current signals
│   ├── orders.py              # Order management
│   ├── positions.py           # Position management, trailing
│   ├── config.py              # Read/write parameters, instruments
│   ├── logs.py                # Query structured logs
│   ├── pine.py                # Pine script management, transpilation
│   └── ws.py                  # WebSocket hub (live data, signals, agent state)
├── services/
│   ├── __init__.py
│   ├── agent_service.py       # Agent lifecycle (init, run, stop, status)
│   ├── analysis_service.py    # Wraps arpabox.analysis
│   ├── backtest_service.py    # Wraps backtest pipeline
│   ├── config_service.py      # Read/write JSON configs
│   ├── log_service.py         # Parse/query JSONL logs
│   ├── platform_service.py    # Platform client factory & management
│   ├── pine_service.py        # Trigger pines2pine, pine2py, pine2mq5
│   └── signal_service.py      # Signal aggregation from all platforms
├── models/
│   ├── __init__.py
│   ├── responses.py           # API response schemas
│   └── requests.py            # API request schemas
└── core/
    ├── __init__.py
    ├── config.py              # Cockpit-specific config (port, allowed origins)
    └── events.py              # Event bus for WebSocket broadcasting
```

### Key Design Decisions

1. **No database** — ArpaBox already uses `.json` config files and `.jsonl` logs. Cockpit reads/writes those files directly. A DB would be redundant duplication.

2. **Agent as subprocess** — Running trading agents inside the FastAPI process is risky (crash takes down dashboard). Instead:
   - Backend spawns agent as a **managed subprocess** (`asyncio.create_subprocess_exec`)
   - Communicates via stdout/stderr JSON streams
   - WebSocket broadcasts agent state to frontend
   - Dashboard survives agent crashes

3. **Event bus** — Internal pub/sub for broadcasting real-time updates:
   ```
   AgentStateChanged → ws/agent
   SignalDetected    → ws/signals
   OrderFilled       → ws/live
   PositionUpdated   → ws/live
   ```

4. **Config file locking** — Use `filelock` to prevent concurrent writes to `parameters.json` and `instruments.json` when agent is running.

5. **Platform client pooling** — Maintain one client per platform. MT5 connection is persistent; eToro uses httpx async client with connection pooling.

---

## Frontend (Angular 21)

### Why Angular?

- Strong typing with TypeScript (matches ArpaBox's Pydantic discipline)
- Built-in dependency injection, routing, forms, HTTP client
- Component architecture suits dashboard panels
- Angular Material + CDK for professional trading-desk UI
- Signals API (stable since Angular 19, mature in 21) for reactive state without RxJS overhead on simple cases

### Module Structure

```
frontend/src/app/
├── core/
│   ├── services/
│   │   ├── api.service.ts              # HTTP client wrapper
│   │   ├── websocket.service.ts        # WS connection manager
│   │   ├── theme.service.ts            # Dark/light theme
│   │   └── notification.service.ts     # Toast/snackbar alerts
│   ├── interceptors/
│   │   └── error.interceptor.ts        # Global HTTP error handling
│   ├── guards/
│   │   └── platform-connected.guard.ts # Route guard: platform must be up
│   └── models/
│       ├── platform.model.ts           # Platform, Agent, Config types
│       ├── trading.model.ts            # Box, Signal, Order, Position types
│       ├── analysis.model.ts           # AnalysisResult, Trend, etc.
│       └── log.model.ts               # Log entry types
├── shared/
│   ├── components/
│   │   ├── chart/                      # TradingView Lightweight Charts wrapper
│   │   ├── box-card/                   # Box visualization card
│   │   ├── signal-badge/              # Signal A/B indicator
│   │   ├── pnl-display/              # P/L with color coding
│   │   ├── status-indicator/          # Green/yellow/red dot
│   │   └── json-editor/              # JSON config editor
│   ├── pipes/
│   │   ├── timeago.pipe.ts           # "3 min ago"
│   │   └── currency.pipe.ts          # Format with symbol
│   └── directives/
│       └── click-outside.directive.ts
├── layout/
│   ├── shell/                         # Main layout (sidebar + content)
│   ├── sidebar/                       # Navigation menu
│   └── topbar/                        # Platform selector, status, clock
├── features/
│   ├── dashboard/                     # Overview: P/L, positions, agent status
│   ├── platforms/                     # Platform management & agent control
│   ├── chart/                         # Live chart with ArpaBox overlays
│   ├── signals/                       # Signal monitor (real-time)
│   ├── orders/                        # Order book & management
│   ├── positions/                     # Open positions & trailing
│   ├── backtest/                      # Backtest runner & results viewer
│   ├── analysis/                      # Symbol analysis, scanner, compare
│   ├── logs/                          # Structured log viewer
│   ├── config/                        # Configuration editor
│   ├── pine/                          # Pine script management
│   ├── risk/                          # Risk dashboard & safeguards
│   └── llm/                           # LLM bridge monitor
└── app.routes.ts                      # Lazy-loaded route definitions
```

### State Management

Use **NgRx Signal Store** — lightweight, signal-based:

```
PlatformStore   → connected platforms, active platform, agent states
TradingStore    → open positions, pending orders, daily P/L
SignalStore     → active signals, signal history
AnalysisStore   → current analysis, active box, trend
ConfigStore     → loaded parameters, instruments
```

No heavy NgRx/Effects unless complexity demands it. Start simple, scale if needed.

### Charting

Use **TradingView Lightweight Charts** (open source, MIT license):
- Candlestick chart with real-time updates via WebSocket
- Custom overlays: boxes (rectangles), Fibonacci levels (horizontal lines), MA500 (line series)
- Signal markers (arrows/labels at entry points)
- Volume histogram

### Real-Time Data Flow

```
Backend (Agent running)
    │
    ├─ WebSocket /ws/live ────────► Angular WebSocketService
    │   { type: "candle", data: {...} }     │
    │   { type: "signal", data: {...} }     ├──► SignalStore.update()
    │   { type: "order_filled", data: {...}}├──► TradingStore.update()
    │   { type: "position_update", ... }    ├──► Chart overlay update
    │                                        └──► NotificationService.toast()
    │
    └─ WebSocket /ws/agent ───────► Angular WebSocketService
        { status: "running", cycle: 42,     │
          capital: 9850, daily_pnl: -150 }  └──► PlatformStore.updateAgent()
```

---

## Communication Protocols

### REST API

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/dashboard/summary` | GET | Global overview (capital, P/L, positions count, agent status per platform) |
| `/api/dashboard/pnl` | GET | P/L history (daily, weekly, monthly) |
| `/api/platforms` | GET | List platforms with connection status |
| `/api/platforms/{id}/connect` | POST | Initialize platform client |
| `/api/platforms/{id}/agent/start` | POST | Start agent (mode: demo/real) |
| `/api/platforms/{id}/agent/stop` | POST | Stop running agent |
| `/api/platforms/{id}/agent/status` | GET | Agent state snapshot |
| `/api/analysis/{symbol}` | GET | Run analysis on symbol |
| `/api/analysis/scan` | GET | Scan watchlist for signals |
| `/api/backtest/run` | POST | Start backtest (async, returns job ID) |
| `/api/backtest/{id}` | GET | Get backtest results |
| `/api/backtest/list` | GET | List past backtests |
| `/api/signals/current` | GET | Active signals across platforms |
| `/api/signals/history` | GET | Signal history with filters |
| `/api/orders` | GET | Pending orders |
| `/api/orders/{id}/cancel` | DELETE | Cancel pending order |
| `/api/positions` | GET | Open positions |
| `/api/positions/{id}/close` | POST | Close position |
| `/api/config/{platform}` | GET | Get platform config (params + instruments) |
| `/api/config/{platform}` | PUT | Update platform config |
| `/api/logs` | GET | Query logs (platform, env, category, date range) |
| `/api/pine/scripts` | GET | List Pine scripts |
| `/api/pine/transpile` | POST | Trigger transpilation (pine2py, pine2mq5) |
| `/api/pine/merge` | POST | Trigger pines2pine merge |
| `/api/pine/deploy` | POST | Deploy to MT5 terminal |
| `/api/llm/status` | GET | LLM bridge connection status |
| `/api/llm/history` | GET | LLM verdicts history |

### WebSocket Channels

| Channel | Direction | Payload |
|---------|-----------|---------|
| `/ws/live` | Server → Client | Candle updates, order fills, position changes |
| `/ws/signals` | Server → Client | New signal detected events |
| `/ws/agent` | Server → Client | Agent state (cycle count, status, capital, P/L) |
| `/ws/logs` | Server → Client | Live log stream (tail -f equivalent) |

---

## Security Considerations

1. **Local-only by default** — Bind to `127.0.0.1`, not `0.0.0.0`. This is a local trading tool, not a public service.
2. **No authentication in Phase 1** — Running locally, auth is unnecessary overhead. Add optional JWT if remote access needed later.
3. **API keys never leave backend** — `.env` files read server-side only. Frontend never sees credentials.
4. **Config validation** — Backend validates all config writes with Pydantic before saving. Reject invalid parameters.
5. **Rate limiting on destructive actions** — Close position, cancel order, start agent: 1 req/sec per action type.
6. **CORS** — Only allow `http://localhost:4200` (Angular dev server) and production origin.

---

## Deployment

### Development
```bash
# Backend
cd cockpit/backend
pip install -e ".[dev]"
uvicorn main:app --reload --port 8000

# Frontend
cd cockpit/frontend
npm install
ng serve  # http://localhost:4200
```

### Production (Local)
```bash
# Build Angular
cd cockpit/frontend
ng build --configuration=production

# Serve static files from FastAPI
# FastAPI mounts dist/ as static files
cd cockpit/backend
uvicorn main:app --port 8000
# Access at http://localhost:8000
```

No Docker, no cloud — this runs on the trader's machine alongside MT5 and the trading agents.
