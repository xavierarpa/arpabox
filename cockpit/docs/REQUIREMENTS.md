# Feature Requirements — ArpaBox Cockpit

## Module Index

| # | Module | Priority | Phase |
|---|--------|----------|-------|
| 1 | [Dashboard](#1-dashboard) | P0 | 1 |
| 2 | [Platform Control](#2-platform-control) | P0 | 1 |
| 3 | [Live Chart](#3-live-chart) | P0 | 1 |
| 4 | [Signal Monitor](#4-signal-monitor) | P0 | 1 |
| 5 | [Order Management](#5-order-management) | P0 | 1 |
| 6 | [Position Management](#6-position-management) | P0 | 1 |
| 7 | [Log Viewer](#7-log-viewer) | P1 | 2 |
| 8 | [Configuration Editor](#8-configuration-editor) | P1 | 2 |
| 9 | [Backtest Runner](#9-backtest-runner) | P1 | 2 |
| 10 | [Analysis Tools](#10-analysis-tools) | P1 | 2 |
| 11 | [Risk Dashboard](#11-risk-dashboard) | P1 | 2 |
| 12 | [Pine Script Manager](#12-pine-script-manager) | P2 | 3 |
| 13 | [LLM Bridge Monitor](#13-llm-bridge-monitor) | P2 | 3 |
| 14 | [Notifications & Alerts](#14-notifications--alerts) | P2 | 3 |

---

## 1. Dashboard

**Purpose**: At-a-glance overview of the entire trading operation.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| DASH-01 | Show total capital across all platforms | Display |
| DASH-02 | Show today's P/L (absolute and percentage) with color coding (green/red) | Display |
| DASH-03 | Show number of open positions per platform | Display |
| DASH-04 | Show agent status per platform (running/stopped/error) with uptime | Display |
| DASH-05 | Show daily trade count vs max allowed | Display |
| DASH-06 | Show current trading session (London/NY/Off) with countdown to next | Display |
| DASH-07 | Show last signal detected (type, symbol, time) | Display |
| DASH-08 | Show P/L chart (line chart, last 30 days) | Chart |
| DASH-09 | Show win rate (last 7d, 30d, all-time) | Display |
| DASH-10 | Quick-action buttons: Start/Stop all agents | Action |
| DASH-11 | Show safeguard status (paused? daily loss limit hit? max trades hit?) | Display |
| DASH-12 | Auto-refresh every 5 seconds (configurable) | Behavior |

### Data Sources
- `GET /api/dashboard/summary` → Capital, positions, agent states, safeguards
- `GET /api/dashboard/pnl` → P/L history for chart
- `WS /ws/agent` → Real-time agent state updates
- `WS /ws/live` → Real-time position/order updates

---

## 2. Platform Control

**Purpose**: Manage platform connections and agent lifecycle.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| PLAT-01 | List all platforms (eToro, MT5, TradingView) with connection status | Display |
| PLAT-02 | Connect/disconnect to a platform (initialize client) | Action |
| PLAT-03 | Start agent with mode selector (demo/real) | Action |
| PLAT-04 | Stop running agent (graceful shutdown) | Action |
| PLAT-05 | Show agent mode (bot deterministic vs LLM agent) | Display |
| PLAT-06 | Toggle LLM execution permission (llm_can_execute) | Action |
| PLAT-07 | Show current cycle number, last cycle timestamp | Display |
| PLAT-08 | Show agent configuration summary (cycle interval, symbols, session mode) | Display |
| PLAT-09 | Emergency stop: kill agent immediately (no graceful shutdown) | Action |
| PLAT-10 | Show platform health (API rate limits, connection latency) | Display |
| PLAT-11 | Confirmation dialog for real-mode agent start | Safety |
| PLAT-12 | Confirmation dialog for emergency stop | Safety |

### Data Sources
- `GET /api/platforms` → Platform list and status
- `POST /api/platforms/{id}/connect` → Initialize
- `POST /api/platforms/{id}/agent/start` → Start with body `{mode, use_llm, llm_can_execute}`
- `POST /api/platforms/{id}/agent/stop` → Graceful stop
- `WS /ws/agent` → Live agent state

---

## 3. Live Chart

**Purpose**: Professional trading chart with ArpaBox strategy overlays.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| CHART-01 | Candlestick chart with zoom, pan, crosshair | Display |
| CHART-02 | Box overlays (rectangles) with color by direction (green=UP_BOX, red=DOWN_BOX) | Overlay |
| CHART-03 | Box phase indicator (BUILDING=dashed, CONFIRMED=solid, BROKEN=dimmed) | Overlay |
| CHART-04 | Fibonacci level lines (0.5, 0.618, 0.764) inside confirmed boxes | Overlay |
| CHART-05 | MA500 line overlay | Overlay |
| CHART-06 | Signal markers (arrow up/down at entry price with label A/B) | Overlay |
| CHART-07 | SL/TP lines for open positions | Overlay |
| CHART-08 | Volume histogram below chart | Display |
| CHART-09 | Symbol selector dropdown | Control |
| CHART-10 | Timeframe selector (1m, 5m, 15m, 30m, 1H, 4H, 1D, 1W) | Control |
| CHART-11 | Real-time candle updates via WebSocket | Behavior |
| CHART-12 | Toggle overlays on/off individually | Control |
| CHART-13 | Show structure labels (HH, HL, LH, LL) from StructureEngine | Overlay |

### Data Sources
- `GET /api/analysis/{symbol}` → Historical candles + analysis overlays
- `WS /ws/live` → Real-time candle stream
- `WS /ws/signals` → New signal markers

### Library
TradingView Lightweight Charts v4 (open source)

---

## 4. Signal Monitor

**Purpose**: Track all signals detected by the strategy engines in real time.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| SIG-01 | Real-time signal feed (newest first) | Display |
| SIG-02 | Show signal type (A or B), direction (UP/DOWN), symbol | Display |
| SIG-03 | Show entry price, SL price, associated box (top/bottom) | Display |
| SIG-04 | Show timestamp and age ("2 min ago") | Display |
| SIG-05 | Show LLM verdict if applicable (APPROVE/VETO/ABSTAIN + confidence) | Display |
| SIG-06 | Filter by platform, symbol, signal type, date range | Filter |
| SIG-07 | Color code: green=approved/executed, orange=pending, red=vetoed | Display |
| SIG-08 | Click signal → jump to chart at that timestamp | Navigation |
| SIG-09 | Signal count per session (today's stats) | Display |
| SIG-10 | Audio alert on new signal (configurable, off by default) | Behavior |

### Data Sources
- `GET /api/signals/current` → Active signals
- `GET /api/signals/history` → Historical signals with filters
- `WS /ws/signals` → Real-time new signals

---

## 5. Order Management

**Purpose**: View and manage pending orders.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| ORD-01 | Table of pending orders (symbol, type, price, lots, SL, platform) | Display |
| ORD-02 | Cancel individual pending order | Action |
| ORD-03 | Cancel all pending orders (with confirmation) | Action |
| ORD-04 | Show order creation timestamp and age | Display |
| ORD-05 | Show Fibonacci level for fragmented orders (0.5, 0.618, 0.764) | Display |
| ORD-06 | Filter by platform, symbol | Filter |
| ORD-07 | Order history (filled, cancelled, rejected) with date filter | Display |
| ORD-08 | Real-time updates when orders fill/cancel | Behavior |

### Data Sources
- `GET /api/orders` → Pending orders
- `DELETE /api/orders/{id}/cancel` → Cancel order
- `WS /ws/live` → Order fill/cancel events

---

## 6. Position Management

**Purpose**: Monitor and control open positions.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| POS-01 | Table of open positions (symbol, direction, entry, current price, P/L, SL, platform) | Display |
| POS-02 | Close individual position (with confirmation) | Action |
| POS-03 | Close all positions (with confirmation) | Action |
| POS-04 | Show trailing stop status (breakeven hit? current SL distance) | Display |
| POS-05 | Show position duration | Display |
| POS-06 | Real-time P/L updates | Behavior |
| POS-07 | Color code rows by P/L (green positive, red negative) | Display |
| POS-08 | Position history (closed) with date filter | Display |
| POS-09 | Total unrealized P/L at top | Display |

### Data Sources
- `GET /api/positions` → Open positions
- `POST /api/positions/{id}/close` → Close position
- `WS /ws/live` → Position updates

---

## 7. Log Viewer

**Purpose**: Browse and search structured JSONL logs from all platforms.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| LOG-01 | Filter by platform (etoro, mt5, tradingview) | Filter |
| LOG-02 | Filter by environment (backtest, demo, real) | Filter |
| LOG-03 | Filter by category (analysis, signals, orders, positions, state, errors, summary) | Filter |
| LOG-04 | Filter by date range | Filter |
| LOG-05 | Full-text search within log entries | Filter |
| LOG-06 | Expandable JSON viewer for each log entry | Display |
| LOG-07 | Auto-scroll to latest entry (live tail mode) | Behavior |
| LOG-08 | Color code by category (red=errors, orange=signals, blue=orders) | Display |
| LOG-09 | Export logs as JSON or CSV | Action |
| LOG-10 | Show log file size and entry count per file | Display |
| LOG-11 | Live log streaming via WebSocket | Behavior |

### Data Sources
- `GET /api/logs?platform=X&env=Y&category=Z&from=&to=&q=` → Query logs
- `WS /ws/logs` → Live log stream

---

## 8. Configuration Editor

**Purpose**: Edit ArpaBox configurations live without touching JSON files manually.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| CFG-01 | Edit `parameters.json` per platform (strategy, session, agent, backtest sections) | Action |
| CFG-02 | Edit `instruments.json` per platform (add/remove/modify symbols) | Action |
| CFG-03 | Edit `arpabox.toml` (global settings) | Action |
| CFG-04 | Form-based UI with labels, descriptions, and validation for known fields | UX |
| CFG-05 | Raw JSON editor as fallback (with syntax highlighting) | UX |
| CFG-06 | Show current vs saved diff before applying | Safety |
| CFG-07 | Disable editing while agent is running (or warn) | Safety |
| CFG-08 | Validation errors shown inline before save | Safety |
| CFG-09 | Restore from backup (auto-backup before each save) | Safety |
| CFG-10 | Show which fields are overridden by `.env` | Display |

### Data Sources
- `GET /api/config/{platform}` → Current config
- `PUT /api/config/{platform}` → Update config

---

## 9. Backtest Runner

**Purpose**: Run backtests and view results without CLI.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| BT-01 | Configure backtest: symbol, period/count, capital, risk %, session mode | Form |
| BT-02 | Select data source (eToro cache, yfinance, MT5) | Form |
| BT-03 | Run backtest (async, show progress) | Action |
| BT-04 | Results: Win rate, total P/L, Sharpe ratio, Sortino ratio, max drawdown | Display |
| BT-05 | Results chart: equity curve, drawdown chart | Chart |
| BT-06 | Results: trade list with entry/exit/P/L per trade | Display |
| BT-07 | Results: box overlays on chart (same as live chart) | Chart |
| BT-08 | Compare multiple backtests side by side | Display |
| BT-09 | Save/load backtest configurations as presets | Action |
| BT-10 | List past backtest results from `logs/*/backtest/` | Display |
| BT-11 | Monte Carlo simulation results (if iterations > 0) | Display |

### Data Sources
- `POST /api/backtest/run` → Start backtest (returns job_id)
- `GET /api/backtest/{id}` → Results (poll until complete)
- `GET /api/backtest/list` → Past backtests

---

## 10. Analysis Tools

**Purpose**: Run symbol analysis, scan watchlist, compare instruments.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| ANA-01 | Analyze single symbol: trend, active box, signal, MA500, invalidation | Action |
| ANA-02 | Scan watchlist: table of all instruments with current signal status | Action |
| ANA-03 | Compare symbols: side-by-side analysis cards | Action |
| ANA-04 | Ask LLM: free-text market question (wraps TradingView `ask` command) | Action |
| ANA-05 | Debate: provide thesis, LLM argues for/against with data | Action |
| ANA-06 | Show analysis timestamp and data freshness | Display |
| ANA-07 | One-click "Analyze" from any symbol mention in the app | Navigation |

### Data Sources
- `GET /api/analysis/{symbol}` → Full analysis
- `GET /api/analysis/scan` → Watchlist scan
- `POST /api/analysis/compare` → Multi-symbol comparison
- `POST /api/analysis/ask` → LLM question
- `POST /api/analysis/debate` → LLM debate

---

## 11. Risk Dashboard

**Purpose**: Dedicated view for risk management and safeguard monitoring.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| RISK-01 | Current risk exposure: total capital at risk (sum of SL distances × lots) | Display |
| RISK-02 | Daily P/L vs daily loss limit (progress bar) | Display |
| RISK-03 | Trades today vs max_trades_per_day | Display |
| RISK-04 | Safeguard status: paused? why? (daily loss, manual, error) | Display |
| RISK-05 | Max drawdown (current streak) | Display |
| RISK-06 | Risk per position breakdown table | Display |
| RISK-07 | Historical risk metrics chart (drawdown over time) | Chart |
| RISK-08 | Manual pause/unpause trading | Action |
| RISK-09 | Alert when approaching limits (>80% daily loss, >80% max trades) | Behavior |

### Data Sources
- `GET /api/dashboard/summary` → Safeguards, trade count, P/L
- `GET /api/positions` → Position-level risk
- `WS /ws/agent` → Real-time safeguard updates

---

## 12. Pine Script Manager

**Purpose**: Manage Pine scripts, transpile, merge, and deploy.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| PINE-01 | List all Pine scripts (sub-indicators, merged indicator, merged strategy) | Display |
| PINE-02 | View Pine script content (read-only syntax highlighted) | Display |
| PINE-03 | Trigger `pines2pine` merge (combine sub-indicators into full indicator/strategy) | Action |
| PINE-04 | Trigger `pine2py` transpilation (Pine → Python) | Action |
| PINE-05 | Trigger `pine2mq5` transpilation (Pine → MQL5) | Action |
| PINE-06 | Deploy MQL5 files to MT5 terminal directory | Action |
| PINE-07 | Show transpilation output/errors | Display |
| PINE-08 | Show manifest.json (which subs compose the indicator) | Display |
| PINE-09 | Compare: Python transpiled vs Pine source (side by side) | Display |

### Data Sources
- `GET /api/pine/scripts` → Script list
- `POST /api/pine/transpile` → Trigger transpilation
- `POST /api/pine/merge` → Trigger merge
- `POST /api/pine/deploy` → Deploy to MT5

---

## 13. LLM Bridge Monitor

**Purpose**: Monitor LLM signal evaluation and market commentary.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| LLM-01 | Show LLM connection status (Ollama URL, model, connected?) | Display |
| LLM-02 | Show verdict history: signal → verdict → reasoning → confidence | Display |
| LLM-03 | Show market commentary history | Display |
| LLM-04 | Filter verdicts by outcome (APPROVE/VETO/ABSTAIN) | Filter |
| LLM-05 | Show aggregated stats: approval rate, veto rate, accuracy | Display |
| LLM-06 | Test LLM connection (ping) | Action |
| LLM-07 | Change LLM model at runtime | Action |

### Data Sources
- `GET /api/llm/status` → Connection info
- `GET /api/llm/history` → Verdict history

---

## 14. Notifications & Alerts

**Purpose**: System-wide notification framework.

### Requirements

| ID | Requirement | Type |
|----|------------|------|
| NOTIF-01 | Toast notifications for: new signal, order filled, position closed, error | Behavior |
| NOTIF-02 | Notification center (bell icon) with history | Display |
| NOTIF-03 | Sound alerts (configurable per event type) | Behavior |
| NOTIF-04 | Desktop notifications (browser Notification API) | Behavior |
| NOTIF-05 | Configure which events trigger alerts | Settings |
| NOTIF-06 | Severity levels: info, warning, error, critical | Display |
| NOTIF-07 | Critical alerts: full loss limit, agent crash, platform disconnect → modal | Behavior |

### Data Sources
- All WebSocket channels → event-driven notifications

---

## Non-Functional Requirements

| ID | Requirement | Category |
|----|------------|----------|
| NFR-01 | Page load < 2 seconds | Performance |
| NFR-02 | WebSocket reconnect on disconnect (exponential backoff) | Reliability |
| NFR-03 | Dark theme by default (trader-friendly, low eye strain) | UX |
| NFR-04 | Responsive layout (1920px primary, 1366px minimum) | UX |
| NFR-05 | Keyboard shortcuts for common actions (Esc=close modal, S=scan, etc.) | UX |
| NFR-06 | All destructive actions require confirmation dialog | Safety |
| NFR-07 | Local-only access (127.0.0.1 binding) | Security |
| NFR-08 | Auto-save dashboard layout preferences (panel sizes, visible columns) | UX |
| NFR-09 | Graceful degradation when backend is unreachable | Reliability |
| NFR-10 | Accessible (WCAG AA minimum for contrast and keyboard navigation) | Accessibility |
