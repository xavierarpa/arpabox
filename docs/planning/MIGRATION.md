# ArpaBox — Python → TypeScript Migration

> **Completed:** April 2026  
> **Phases:** 0 through 8 (all complete)  
> **Original Python source:** preserved in `legacy/`

---

## Table of Contents

- [Overview](#overview)
- [Architecture — Before vs After](#architecture--before-vs-after)
- [Package Map](#package-map)
- [Dependency Graph](#dependency-graph)
- [Package Details](#package-details)
  - [@arpabox/core](#arpaboxcore)
  - [@arpabox/tools](#arpaboxtools)
  - [@arpabox/etoro](#arpaboxetoro)
  - [@arpabox/tradingview](#arpaboxtradingview)
  - [@arpabox/metatrader5](#arpaboxmetatrader5)
  - [@arpabox/cockpit-backend](#arpaboxcockpit-backend)
  - [Cockpit Frontend (Angular 21)](#cockpit-frontend-angular-21)
- [Key Decisions](#key-decisions)
- [How to Build & Run](#how-to-build--run)
- [Legacy Reference](#legacy-reference)
- [Migration Phases Summary](#migration-phases-summary)

---

## Overview

ArpaBox migrated from a Python monolith (`scripts/core/arpabox/` + `scripts/platforms/` + `cockpit/backend/`) to a **TypeScript monorepo** using local `file:` linked npm packages.

- **Language:** TypeScript 5.7+, ES2022 target, Node16 module resolution
- **Validation:** Zod 3.23+
- **Testing:** Vitest 3.0+
- **Backend:** Hono 4.6+ on Node.js
- **Frontend:** Angular 21
- **Package manager:** npm (not pnpm)
- **Inter-package linking:** `"@arpabox/core": "file:../core"` in each consumer's package.json

---

## Architecture — Before vs After

### Before (Python)

```
scripts/
  core/arpabox/          ← pip install -e . (shared core)
    strategy/
    execution/
    backtest/
    logging_arpa/
    analysis.py
    config.py
    data/
  platforms/
    etoro/               ← eToro REST/WS client + execution
    tradingview/         ← Yahoo data + analysis + CLI
    metatrader5/         ← MT5 SDK wrapper + execution
  tools/
    pine_lib/            ← Pine Script lexer/parser/AST
    pine2js/             ← Pine → JavaScript transpiler
    pine2mq5/            ← Pine → MQL5 transpiler
    pines2pine/          ← Multi-Pine merger
    pine2py/             ← Pine → Python transpiler
cockpit/
  backend/               ← FastAPI REST server
  frontend/              ← Angular 21
```

### After (TypeScript)

```
packages/
  core/                  ← @arpabox/core (strategy, execution, backtest, logging, data, config)
  tools/                 ← @arpabox/tools (pine-lib, pine2js, pine2mq5, pines2pine)
  etoro/                 ← @arpabox/etoro (client, WS, execution, backtest)
  tradingview/           ← @arpabox/tradingview (Yahoo data, analyzer, scanner, backtester, CLI)
  metatrader5/           ← @arpabox/metatrader5 (bridge client → Python micro-service)
cockpit/
  backend/               ← @arpabox/cockpit-backend (Hono server)
  frontend/              ← Angular 21 (unchanged)
scripts/
  platforms/metatrader5/bridge/   ← Python FastAPI micro-service (MT5 SDK requires Python)
legacy/                  ← Original Python source (read-only reference)
```

---

## Package Map

| Python source | TypeScript package | Location |
|---|---|---|
| `scripts/core/arpabox/` | `@arpabox/core` | `packages/core/` |
| `scripts/tools/pine_lib/`, `pine2js/`, `pine2mq5/`, `pines2pine/` | `@arpabox/tools` | `packages/tools/` |
| `scripts/platforms/etoro/` | `@arpabox/etoro` | `packages/etoro/` |
| `scripts/platforms/tradingview/` | `@arpabox/tradingview` | `packages/tradingview/` |
| `scripts/platforms/metatrader5/` | `@arpabox/metatrader5` | `packages/metatrader5/` |
| `cockpit/backend/` (FastAPI) | `@arpabox/cockpit-backend` (Hono) | `cockpit/backend/` |
| `scripts/tools/pine2py/` | *(deferred — pine2js used directly in TS)* | — |

---

## Dependency Graph

```
@arpabox/core  (standalone — Zod only)
      ↑
      ├── @arpabox/etoro
      ├── @arpabox/tradingview  (+yahoo-finance2, +commander)
      ├── @arpabox/metatrader5
      └── @arpabox/cockpit-backend  (+hono, +smol-toml)
                ↑
                └── @arpabox/tools  (also consumed by backend)

@arpabox/tools  (standalone — no deps)
```

---

## Package Details

### @arpabox/core

**Location:** `packages/core/`  
**Purpose:** Shared strategy engines, execution base classes, logging schemas, backtest framework, config, data utilities.

**Source tree:**
```
src/
├── index.ts                ← barrel re-export
├── config.ts               ← Zod schemas: StrategyParams, SessionParams, AgentParams, BacktestParams
├── analysis.ts             ← analyzeCandles(), analyzeCandlesMulti()
├── strategy/
│   ├── types.ts            ← Candle, Box, Signal, Trend, BoxPhase, FragmentedOrder, OpenPosition
│   ├── trend.ts            ← TrendEngine (MA500 macro filter)
│   ├── signals.ts          ← Signal A (50% retracement + pin bar), Signal B (breakout)
│   ├── risk.ts             ← calculateLotSize() — 1% max risk
│   └── session-filter.ts   ← inTradingSession() — London/NY windows
├── execution/
│   ├── base.ts             ← OrderManagerBase, PositionManagerBase (abstract)
│   └── index.ts
├── logging/
│   ├── schemas.ts          ← AnalysisLog, SignalLog, OrderLog, PositionLog, StateLog, ErrorLog
│   ├── logger.ts           ← StructuredLogger
│   └── index.ts
├── backtest/
│   ├── types.ts            ← BacktestResult, TradeRecord
│   ├── runner.ts           ← runBacktest()
│   ├── metrics.ts          ← calculateMetrics()
│   ├── report.ts           ← generateReport()
│   ├── monte-carlo.ts      ← monteCarloSimulation()
│   ├── candle-cache.ts     ← CandleCache
│   ├── candle-parser.ts    ← parseCandleCSV()
│   └── index.ts
└── data/
    ├── yahoo.ts            ← Yahoo Finance REST v8 helpers
    └── index.ts
```

**Key types:**
```typescript
type Trend = 'BULLISH' | 'BEARISH' | 'UNDEFINED';
type BoxPhase = 'BUILDING' | 'CONFIRMED' | 'BROKEN';
interface Candle { timestamp: string; open: number; high: number; low: number; close: number; volume: number; }
interface Signal { type: SignalType; direction: Trend; entryPrice: number; slPrice: number; box?: Box; timestamp: string; }
interface FragmentedOrder { level: number; sl: number; lot: number; orderType: LimitOrderType; }
interface OpenPosition { positionId: string; symbol: string; direction: Trend; entryPrice: number; currentSl: number; lot: number; atBreakeven: boolean; extras?: Record<string, unknown>; }
```

**Subpath exports:**
```json
{
  ".": "./dist/index.js",
  "./strategy": "./dist/strategy/index.js",
  "./execution": "./dist/execution/index.js",
  "./logging": "./dist/logging/index.js",
  "./backtest": "./dist/backtest/index.js",
  "./data": "./dist/data/index.js"
}
```

---

### @arpabox/tools

**Location:** `packages/tools/`  
**Purpose:** Pine Script lexer, parser, AST, and transpilers (→JS, →MQL5, multi-file merger).

**Source tree:**
```
src/
├── index.ts
├── pine-lib/
│   ├── ast.ts          ← AST node types
│   ├── lexer.ts        ← tokenizer
│   ├── parser.ts       ← recursive-descent parser
│   ├── settings.ts     ← extractSettings() from Pine source
│   ├── strip.ts        ← comment/whitespace stripping
│   └── index.ts
├── pine2js/
│   ├── codegen-js.ts   ← AST → JavaScript code generation
│   └── index.ts
├── pine2mq5/
│   ├── codegen-mq5.ts  ← AST → MQL5 code generation
│   └── index.ts
└── pines2pine/
    ├── merger.ts       ← multi-Pine file combination
    └── index.ts
```

**Subpath exports:**
```json
{
  ".": "./dist/index.js",
  "./pine-lib": "./dist/pine-lib/index.js",
  "./pine2js": "./dist/pine2js/index.js",
  "./pine2mq5": "./dist/pine2mq5/index.js",
  "./pines2pine": "./dist/pines2pine/index.js"
}
```

---

### @arpabox/etoro

**Location:** `packages/etoro/`  
**Purpose:** eToro platform integration — REST client, WebSocket, execution, backtest data.

**Source tree:**
```
src/
├── index.ts
├── config.ts               ← loadConfig(), EtoroKeys, AppConfig
├── lib/
│   ├── client.ts           ← EtoroClient (REST, login, instrument queries)
│   ├── ws.ts               ← EtoroWS (WebSocket, price streaming)
│   ├── rate-limiter.ts     ← RateLimiter (token bucket)
│   └── instrument-cache.ts ← InstrumentCache (in-memory instrument lookup)
├── execution/
│   ├── order-manager.ts    ← OrderManager extends OrderManagerBase
│   └── position-manager.ts ← PositionManager extends PositionManagerBase
└── backtest/
    └── data-downloader.ts  ← downloadCandles() from eToro API
```

**Depends on:** `@arpabox/core` (file: link)

---

### @arpabox/tradingview

**Location:** `packages/tradingview/`  
**Purpose:** TradingView/Yahoo analysis — data fetching, multi-symbol analysis, scanner, backtester, CLI.

**Source tree:**
```
src/
├── index.ts
├── config.ts       ← loadConfig(), ToolsConfig
├── data.ts         ← fetchCandles() via Yahoo REST v8 + yahoo-finance2 v2
├── analyzer.ts     ← analyze(), analyzeMulti()
├── scanner.ts      ← scan(), scanReport()
├── backtester.ts   ← runBacktest(), backtestComparison()
└── main.ts         ← CLI entry (commander)
```

**Depends on:** `@arpabox/core`, `yahoo-finance2`, `commander`

**Note:** yahoo-finance2 v2 only exposes `quote()` and `autoc()`. Historical candle data is fetched directly via Yahoo Finance v8 REST API using native `fetch()`.

---

### @arpabox/metatrader5

**Location:** `packages/metatrader5/`  
**Purpose:** MetaTrader 5 bridge — calls Python micro-service via HTTP.

**Source tree:**
```
src/
├── index.ts
├── config.ts                   ← loadConfig(), MT5Keys, AppConfig
├── lib/
│   └── mt5-bridge.ts          ← MT5BridgeClient (HTTP → Python micro-service)
├── execution/
│   ├── order-manager.ts       ← OrderManager extends OrderManagerBase
│   └── position-manager.ts   ← PositionManager extends PositionManagerBase
└── backtest/
    └── data-downloader.ts     ← downloadCandles() via bridge
```

**Depends on:** `@arpabox/core`

**MT5 Bridge Architecture:**
```
TypeScript code ──HTTP──→ Python FastAPI micro-service ──→ MetaTrader5 SDK
                          (scripts/platforms/metatrader5/bridge/)
                          Port 8510
```

The MetaTrader5 Python SDK requires Windows + Python, so a thin Python micro-service wraps it. The TS package calls it via `fetch()`. MAGIC_NUMBER = `202604`.

**Python micro-service files:**
- `scripts/platforms/metatrader5/bridge/mt5_service.py` — FastAPI app
- `scripts/platforms/metatrader5/bridge/mt5_client.py` — MT5 SDK wrapper class

---

### @arpabox/cockpit-backend

**Location:** `cockpit/backend/`  
**Purpose:** REST API server for the Cockpit web UI.

**Stack:** Hono 4.6 + @hono/node-server + smol-toml

**Source tree:**
```
src/
├── index.ts        ← Hono app, CORS, route mounting, static file serving
├── config.ts       ← reads merged workspace config, exposes Settings (port 8000, CORS origins)
└── api/
    ├── health.ts      ← GET /api/health
    ├── config.ts      ← GET/PUT /api/config/*
    ├── accounts.ts    ← GET/POST /api/accounts/*
    ├── dashboard.ts   ← GET /api/dashboard/summary
    ├── logs.ts        ← GET /api/logs/*
    ├── backtest.ts    ← POST /api/backtest/*
    ├── pines.ts       ← GET/POST /api/pines/*
    ├── simulator.ts   ← POST /api/simulator/*
    └── tools.ts       ← POST /api/tools/*
```

**Depends on:** `@arpabox/core`, `@arpabox/tools`

**Key behavior:**
- Reads `arpabox.toml` plus optional local overrides from `arpabox.local.toml`
- CORS allows `http://localhost:4200` (Angular dev server)
- Serves Angular dist from `../frontend/dist/frontend/browser/`
- SPA fallback: all unmatched routes → `index.html`

---

### Cockpit Frontend (Angular 21)

**Location:** `cockpit/frontend/`  
**Output:** `dist/frontend/browser/`  
**Dev server:** `ng serve` on port 4200 (proxies `/api` → `http://localhost:8000`)

**Page structure:**
```
src/app/
├── app.ts, app.routes.ts, app.config.ts
├── core/
│   └── api.service.ts              ← HttpClient wrapper for backend API
├── pages/
│   ├── dashboard/                  ← KPI cards, PnL sparkline, recent runs, platform overview
│   ├── accounts/                   ← Account management + dialog
│   ├── config/                     ← Config form, raw editor, env check
│   ├── logs/
│   │   ├── logs.component.ts       ← Log file browser
│   │   ├── report/                 ← Full backtest report with 14 chart sections:
│   │   │   └── sections/           ← equity-curve, pnl-per-trade, win-loss-doughnut,
│   │   │                              instrument-table, stats-overview, monte-carlo-cards,
│   │   │                              duration-chart, mae-mfe, r-multiple, symbol-pnl,
│   │   │                              symbol-win-loss, gantt-timeline, trade-table
│   │   └── trade-viewer/           ← LightweightCharts trade visualization
│   │       ├── primitives/         ← pine-box, pine-line, pine-label (custom LWC plugins)
│   │       ├── services/           ← chart-manager, drawing-manager, pine-evaluator
│   │       └── components/         ← toolbar, objects-panel, drawing-settings, selection-toolbar
│   ├── backtest/                   ← Backtest runner UI
│   ├── pines/                      ← Pine Script viewer/editor
│   ├── simulator/                  ← Trading simulator
│   ├── operate/                    ← Live operation panel
│   └── tools/                      ← Miscellaneous tools
└── shared/
    ├── components/                 ← chart-card, stat-card, pine-input-editor
    ├── models/                     ← backtest.models
    ├── pipes/                      ← pnl-color pipe
    └── utils/                      ← backtest-charts, trade-derive utilities
```

---

## Key Decisions

| Decision | Rationale |
|---|---|
| **npm `file:` links** instead of npm workspaces | Simpler — no workspace hoisting issues, each package has its own node_modules |
| **Hono** instead of Express/Fastify | Ultra-lightweight, edge-compatible, TypeScript-native |
| **Zod** for config validation | Runtime validation with auto-inferred TS types, replaces Pydantic |
| **yahoo-finance2 + raw REST v8** | Library handles quotes; historical data uses raw `fetch()` because v2 dropped `chart()`/`historical()` |
| **MT5 Python micro-service** | MT5 SDK is Python-only (Windows); thin HTTP bridge is the cleanest interop |
| **`Candle.timestamp` is `string`** (ISO) | Consistent serialization, avoids Date object pitfalls |
| **`Trend` = `'BULLISH'/'BEARISH'/'UNDEFINED'`** | Not LONG/SHORT — matches strategy domain language |
| **No `composite: true`** in tsconfig | Packages link via `file:` protocol, not TS project references |
| **pine2py deferred** | Pine → Python transpiler not needed when pine2js runs natively in TS |

---

## How to Build & Run

### Prerequisites

- Node.js 20+
- npm 10+
- Python 3.11+ (only for MT5 bridge)

### Build all packages

```bash
# From workspace root
cd packages/core    && npm install && npm run build
cd packages/tools   && npm install && npm run build
cd packages/etoro   && npm install && npm run build
cd packages/tradingview && npm install && npm run build
cd packages/metatrader5 && npm install && npm run build
cd cockpit/backend  && npm install && npm run build
```

### Run Cockpit

```bash
# Terminal 1 — Backend
cd cockpit/backend
npm start                    # http://localhost:8000

# Terminal 2 — Frontend (dev mode)
cd cockpit/frontend
npx ng serve                 # http://localhost:4200 (proxies /api → :8000)
```

### Run MT5 Bridge (Windows only)

```bash
cd scripts/platforms/metatrader5/bridge
pip install fastapi uvicorn MetaTrader5 numpy
python mt5_service.py        # http://localhost:8510
```

### Run TradingView CLI

```bash
cd packages/tradingview
node dist/main.js analyze GOLD BTC
node dist/main.js scan --watchlist DEFAULT_WATCHLIST
```

### Type-check without building

```bash
cd packages/core && npx tsc --noEmit
# Repeat for each package
```

### Run tests

```bash
cd packages/core && npm test
# Repeat for each package
```

---

## Legacy Reference

All original Python files are in `legacy/` — **read-only, do not modify.**

Full mapping table: see [legacy/README.md](../legacy/README.md).

Key folders:
- `legacy/core/` → `packages/core/`
- `legacy/tools/` → `packages/tools/`
- `legacy/etoro/` → `packages/etoro/`
- `legacy/tradingview/` → `packages/tradingview/`
- `legacy/metatrader5/` → `packages/metatrader5/`
- `legacy/cockpit-backend/` → `cockpit/backend/`

**Note:** Python source in `scripts/core/arpabox/` and `scripts/tools/` is intentionally NOT removed — still used by active Python scripts (e.g., Pine transpilers, some platform tools).

---

## Migration Phases Summary

| Phase | Scope | What was done |
|---|---|---|
| **0** | Setup | Created `packages/` structure, tsconfig, package.json for core + tools |
| **1** | @arpabox/core | Strategy types, Zod config, execution base, logging schemas, backtest framework, data utils |
| **2** | @arpabox/tools | Pine lexer/parser/AST, pine2js codegen, pine2mq5 codegen, pines2pine merger |
| **3** | Cockpit Backend | FastAPI → Hono. 9 API routes: health, config, accounts, dashboard, logs, backtest, pines, simulator, tools |
| **4** | Frontend integration | Fixed serveStatic paths, Angular proxy config, verified SPA fallback |
| **5** | @arpabox/etoro | REST client, WS, rate limiter, instrument cache, order/position managers, data downloader |
| **6** | @arpabox/tradingview | Yahoo v8 REST data, analyzer, scanner, backtester, CLI with commander |
| **7** | @arpabox/metatrader5 | Bridge client, order/position managers, data downloader, Python micro-service at port 8510 |
| **8** | Legacy + cleanup | Copied original Python to `legacy/`, created README mapping, __pycache__ cleanup |

---

## Verified State (April 2026)

| Check | Status |
|---|---|
| `tsc --noEmit` all 6 packages | ✅ 0 errors |
| `dist/` built for all packages | ✅ Fresh |
| Backend starts on `:8000` | ✅ No warnings |
| Angular frontend builds | ✅ Clean |
| Cross-package imports resolve at runtime | ✅ core, tools/pine-lib, tools/pine2js |
| package.json main/types → existing files | ✅ 5/5 |
| Legacy folder complete | ✅ 6 subdirs |
| MT5 Python bridge syntax | ✅ Valid |
