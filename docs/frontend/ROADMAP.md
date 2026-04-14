# Roadmap — ArpaBox Cockpit

## Phase Overview

| Phase | Name | Focus | Deliverables |
|-------|------|-------|-------------|
| **0** | Foundation | Project scaffolding, backend skeleton, frontend shell | Running app with empty pages |
| **1** | Trading Core | Dashboard, Chart, Signals, Orders, Positions, Platform Control | Operational trading dashboard |
| **2** | Intelligence | Backtest, Analysis, Risk Dashboard, Logs, Config Editor | Full analysis and management suite |
| **3** | Tools & Polish | Pine Manager, LLM Monitor, Notifications, UX polish | Complete feature set |
| **4** | Hardening | Tests, error handling, performance, documentation | Production-ready local tool |

---

## Phase 0 — Foundation

**Goal**: Get both frontend and backend running with communication established.

### Backend Tasks

| # | Task | Details |
|---|------|---------|
| 0.1 | Init `cockpit/backend/` | `pyproject.toml`, directory structure, dependencies |
| 0.2 | FastAPI app factory | `main.py` with CORS, lifespan, static file mount |
| 0.3 | Health endpoint | `GET /api/health` → `{ status: "ok", version: "0.1.0" }` |
| 0.4 | Config loading | Read `arpabox.toml`, detect available platforms |
| 0.5 | WebSocket hub | Basic `/ws/ping` for connection testing |
| 0.6 | Event bus | Internal pub/sub for broadcasting to WS clients |

### Frontend Tasks

| # | Task | Details |
|---|------|---------|
| 0.7 | Scaffold Angular 21 | `ng new cockpit-frontend --style=scss --routing --ssr=false` |
| 0.8 | Angular Material setup | Install, configure dark theme, custom palette |
| 0.9 | Layout shell | Sidebar + topbar + content area + status bar |
| 0.10 | Core services | `ApiService`, `WebSocketService`, `ThemeService` |
| 0.11 | Route skeleton | Lazy-loaded routes for all feature pages (empty components) |
| 0.12 | Proxy config | `proxy.conf.json` → forward `/api` and `/ws` to backend :8000 |

### Integration

| # | Task | Details |
|---|------|---------|
| 0.13 | Frontend calls backend health | Verify end-to-end communication |
| 0.14 | WebSocket ping/pong | Verify real-time channel works |

**Milestone**: Browser shows Cockpit shell, sidebar navigation works, backend responds to API calls.

---

## Phase 1 — Trading Core

**Goal**: A functional trading dashboard that can replace CLI for daily operations.

### Module: Dashboard (DASH)

| # | Task | Details |
|---|------|---------|
| 1.1 | Backend: `GET /api/dashboard/summary` | Aggregate capital, P/L, positions, agent status from all platforms |
| 1.2 | Backend: `GET /api/dashboard/pnl` | Parse state logs for P/L history |
| 1.3 | Frontend: Summary cards | 4 KPI cards (capital, P/L, positions, trades) |
| 1.4 | Frontend: P/L chart | Line chart with Chart.js (30-day equity curve) |
| 1.5 | Frontend: Agent status panel | Status per platform with start/stop buttons |
| 1.6 | Frontend: Recent signals widget | Last 5 signals with type/symbol/time |
| 1.7 | Frontend: Safeguards widget | Daily loss bar, trade count bar, session indicator |

### Module: Platform Control (PLAT)

| # | Task | Details |
|---|------|---------|
| 1.8 | Backend: `GET /api/platforms` | List platforms with connection status |
| 1.9 | Backend: Agent subprocess manager | `AgentService` — spawn, monitor, kill agent processes |
| 1.10 | Backend: `/api/platforms/{id}/agent/start` | Start agent subprocess with mode/config |
| 1.11 | Backend: `/api/platforms/{id}/agent/stop` | Graceful shutdown (send SIGTERM, wait, force kill) |
| 1.12 | Backend: `/ws/agent` | Stream agent stdout as JSON events |
| 1.13 | Frontend: Platform cards | 3 cards with status, connect/disconnect, agent controls |
| 1.14 | Frontend: Agent log stream | Live feed of agent output in platform detail view |
| 1.15 | Frontend: Confirmation dialogs | Real mode start, emergency stop |

### Module: Live Chart (CHART)

| # | Task | Details |
|---|------|---------|
| 1.16 | Backend: `GET /api/analysis/{symbol}` | Return candles + boxes + signals + MA500 |
| 1.17 | Frontend: Lightweight Charts wrapper | Angular component wrapping TW Lightweight Charts |
| 1.18 | Frontend: Candlestick + volume | Basic chart with timeframe/symbol selectors |
| 1.19 | Frontend: Box overlays | Rectangles with color by direction, style by phase |
| 1.20 | Frontend: Fibonacci lines | Horizontal lines at 0.5, 0.618, 0.764 |
| 1.21 | Frontend: MA500 overlay | Line series |
| 1.22 | Frontend: Signal markers | Arrow markers at signal entry points |
| 1.23 | Frontend: Real-time updates | WS-driven candle streaming |
| 1.24 | Frontend: Overlay toggles | Checkboxes to show/hide each overlay |

### Module: Signal Monitor (SIG)

| # | Task | Details |
|---|------|---------|
| 1.25 | Backend: `GET /api/signals/current` | Parse signal logs, return active signals |
| 1.26 | Backend: `GET /api/signals/history` | Signal history with platform/type/date filters |
| 1.27 | Backend: `/ws/signals` | Broadcast new signals in real-time |
| 1.28 | Frontend: Signal feed | Real-time list with badges (A/B), direction, LLM verdict |
| 1.29 | Frontend: Filters | Platform, symbol, type, date range |
| 1.30 | Frontend: Click-to-chart | Navigate to chart at signal timestamp |

### Module: Orders (ORD)

| # | Task | Details |
|---|------|---------|
| 1.31 | Backend: `GET /api/orders` | Pending orders from platform clients |
| 1.32 | Backend: `DELETE /api/orders/{id}/cancel` | Cancel pending order |
| 1.33 | Frontend: Order table | Pending orders with cancel buttons |
| 1.34 | Frontend: Order history | Filled/cancelled/rejected with date filter |

### Module: Positions (POS)

| # | Task | Details |
|---|------|---------|
| 1.35 | Backend: `GET /api/positions` | Open positions from platform clients |
| 1.36 | Backend: `POST /api/positions/{id}/close` | Close position |
| 1.37 | Backend: `/ws/live` | Position P/L updates stream |
| 1.38 | Frontend: Position table | Open positions with live P/L, close buttons |
| 1.39 | Frontend: Position history | Closed positions with P/L summary |

**Milestone**: Can start/stop agents, see signals, manage orders and positions, view chart with strategy overlays — all from browser. CLI no longer needed for daily operations.

---

## Phase 2 — Intelligence

**Goal**: Analysis, backtesting, risk management, and full configuration from the dashboard.

### Module: Backtest Runner (BT)

| # | Task | Details |
|---|------|---------|
| 2.1 | Backend: `POST /api/backtest/run` | Run backtest pipeline as background task |
| 2.2 | Backend: `GET /api/backtest/{id}` | Poll backtest status and results |
| 2.3 | Backend: `GET /api/backtest/list` | List past backtests from log directories |
| 2.4 | Frontend: Config form | Symbol, source, period, capital, risk, session |
| 2.5 | Frontend: Results dashboard | KPI cards (win rate, P/L, Sharpe, drawdown) |
| 2.6 | Frontend: Equity curve | Chart.js line chart |
| 2.7 | Frontend: Trade list | Table with all backtest trades |
| 2.8 | Frontend: Backtest history | Browse past results |

### Module: Analysis Tools (ANA)

| # | Task | Details |
|---|------|---------|
| 2.9 | Backend: `GET /api/analysis/scan` | Scan all watchlist symbols |
| 2.10 | Backend: `POST /api/analysis/compare` | Multi-symbol comparison |
| 2.11 | Backend: `POST /api/analysis/ask` | LLM market question |
| 2.12 | Backend: `POST /api/analysis/debate` | LLM thesis debate |
| 2.13 | Frontend: Single analysis | Full analysis card with trend, box, signal, MA500 |
| 2.14 | Frontend: Scanner table | Watchlist overview with signal status |
| 2.15 | Frontend: Comparison view | Side-by-side analysis cards |
| 2.16 | Frontend: LLM chat | Ask/debate interface |

### Module: Risk Dashboard (RISK)

| # | Task | Details |
|---|------|---------|
| 2.17 | Backend: Risk aggregation | Compute exposure, drawdown from positions + logs |
| 2.18 | Frontend: Risk exposure | Total capital at risk display |
| 2.19 | Frontend: Limit progress bars | Daily loss limit, max trades |
| 2.20 | Frontend: Safeguard controls | Manual pause/unpause |
| 2.21 | Frontend: Drawdown chart | Historical drawdown over time |

### Module: Log Viewer (LOG)

| # | Task | Details |
|---|------|---------|
| 2.22 | Backend: `GET /api/logs` | Parse JSONL with filters (platform, env, category, date, text) |
| 2.23 | Backend: `/ws/logs` | Live log streaming |
| 2.24 | Frontend: Log viewer | Filterable, expandable JSON entries |
| 2.25 | Frontend: Live tail | Auto-scroll with WS updates |
| 2.26 | Frontend: Export | JSON and CSV download |

### Module: Configuration Editor (CFG)

| # | Task | Details |
|---|------|---------|
| 2.27 | Backend: `GET /api/config/{platform}` | Read parameters + instruments + arpabox.toml |
| 2.28 | Backend: `PUT /api/config/{platform}` | Validate + write config files (with backup) |
| 2.29 | Frontend: Form editor | Typed forms for known fields |
| 2.30 | Frontend: Raw JSON editor | Monaco editor with syntax highlighting |
| 2.31 | Frontend: Diff view | Show changes before save |
| 2.32 | Frontend: Instrument manager | Add/edit/remove instruments in table |

**Milestone**: Full intelligence suite. Run backtests, analyze markets, monitor risk, browse logs, edit configs — all from browser.

---

## Phase 3 — Tools & Polish

**Goal**: Complete feature set with Pine management, LLM monitoring, and notifications.

### Module: Pine Script Manager (PINE)

| # | Task | Details |
|---|------|---------|
| 3.1 | Backend: `GET /api/pine/scripts` | List all .pine, .py, .mq5 files |
| 3.2 | Backend: `POST /api/pine/transpile` | Run pine2py or pine2mq5 |
| 3.3 | Backend: `POST /api/pine/merge` | Run pines2pine |
| 3.4 | Backend: `POST /api/pine/deploy` | Copy MQL5 files to MT5 terminal |
| 3.5 | Frontend: Script list | Tree view of Pine/Python/MQL5 files |
| 3.6 | Frontend: Script viewer | Monaco editor (read-only) with syntax highlighting |
| 3.7 | Frontend: Transpile actions | Buttons to trigger transpilation with output display |
| 3.8 | Frontend: Deploy action | One-click MT5 deploy |

### Module: LLM Bridge Monitor (LLM)

| # | Task | Details |
|---|------|---------|
| 3.9 | Backend: `GET /api/llm/status` | Ollama connection status, model info |
| 3.10 | Backend: `GET /api/llm/history` | Verdict history from logs |
| 3.11 | Frontend: LLM status card | Connection indicator, model name |
| 3.12 | Frontend: Verdict history | Table with signal→verdict→reasoning |
| 3.13 | Frontend: Stats | Approval rate, accuracy metrics |

### Module: Notifications & Alerts (NOTIF)

| # | Task | Details |
|---|------|---------|
| 3.14 | Frontend: Toast service | Snackbar notifications on events |
| 3.15 | Frontend: Notification center | Bell icon with history panel |
| 3.16 | Frontend: Sound alerts | Configurable audio on signals/fills/errors |
| 3.17 | Frontend: Desktop notifications | Browser Notification API integration |
| 3.18 | Frontend: Alert settings | Per-event-type configuration |

### UX Polish

| # | Task | Details |
|---|------|---------|
| 3.19 | Loading states | Skeleton screens, spinners, reconnecting overlay |
| 3.20 | Empty states | Helpful messages with action buttons |
| 3.21 | Keyboard shortcuts | Global shortcuts for navigation |
| 3.22 | Layout persistence | Save sidebar state, column preferences to localStorage |
| 3.23 | Error boundaries | Graceful error handling per page |

**Milestone**: Feature-complete dashboard with polished UX.

---

## Phase 4 — Hardening

**Goal**: Production-ready quality for a local trading tool.

| # | Task | Details |
|---|------|---------|
| 4.1 | Backend unit tests | pytest for all services and API routes |
| 4.2 | Frontend unit tests | Jasmine/Karma for components and services |
| 4.3 | E2E tests | Playwright for critical flows (start agent, view chart, run backtest) |
| 4.4 | Error handling audit | Ensure all API errors surface correctly to frontend |
| 4.5 | Performance profiling | Lazy loading effectiveness, WS message frequency optimization |
| 4.6 | Bundle optimization | Tree-shaking audit, font subsetting |
| 4.7 | Production build pipeline | Single command: build Angular → serve from FastAPI |
| 4.8 | Documentation | API docs (auto-generated), user guide, developer guide |
| 4.9 | README finalization | Installation guide, screenshots, usage |
| 4.10 | Optional: JWT auth | For future remote access scenario |

**Milestone**: Reliable, tested, documented local trading dashboard.

---

## Dependency Graph

```
Phase 0 (Foundation)
    │
    ├── 0.1-0.6   Backend skeleton ──────────────┐
    │                                              │
    └── 0.7-0.12  Frontend skeleton ──────────────┤
                                                   │
                                        0.13-0.14 Integration
                                                   │
Phase 1 (Trading Core)                             │
    │                                              │
    ├── 1.1-1.7   Dashboard ◄──────────────────────┘
    ├── 1.8-1.15  Platform Control (parallel with Dashboard)
    ├── 1.16-1.24 Chart (needs 1.16 backend first)
    ├── 1.25-1.30 Signals (needs Platform Control for WS)
    ├── 1.31-1.34 Orders (needs Platform Control)
    └── 1.35-1.39 Positions (needs Platform Control)
                   │
Phase 2 (Intelligence)
    │              │
    ├── 2.1-2.8   Backtest (independent)
    ├── 2.9-2.16  Analysis (needs Chart component)
    ├── 2.17-2.21 Risk (needs Dashboard + Positions)
    ├── 2.22-2.26 Logs (independent)
    └── 2.27-2.32 Config (independent)
                   │
Phase 3 (Tools & Polish)
    │              │
    ├── 3.1-3.8   Pine (independent)
    ├── 3.9-3.13  LLM (independent)
    ├── 3.14-3.18 Notifications (needs WS from Phase 1)
    └── 3.19-3.23 UX Polish (after all features)
                   │
Phase 4 (Hardening)
    │
    └── 4.1-4.10  Tests, docs, optimization (after feature freeze)
```

---

## Prerequisites Before Starting

Before Phase 0, these ArpaBox core issues should be fixed:

1. **🔴 eToro `env` param bug** — Fix missing `env` parameter in `order_manager.py` and `position_manager.py` (all 4 calls). Without this, eToro live trading from Cockpit will crash.
2. **🔴 eToro `_modify_sl()` stub** — Implement trailing stop modification. Without this, Position Management page shows trailing status but can't actually trail.
3. **🟡 Standardize agent output format** — Agents currently log to files. For Cockpit, agent subprocess should also emit JSON to stdout for the WebSocket bridge to capture. Add a `--cockpit-mode` flag that writes structured JSON to stdout alongside file logging.

These can be fixed in parallel with Phase 0 frontend scaffolding.
