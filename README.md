# ArpaBox

Multi-platform automated trading system. Supports **eToro**, **MetaTrader 5**, and **TradingView**.

## Workspace Structure

```
arpabox/
├── arpabox.toml                # Global config — all interfaces read this
│
├── packages/                   # TypeScript packages (npm, local file: links)
│   ├── core/                   #   @arpabox/core — strategy, execution, backtest, logging, data, config
│   ├── tools/                  #   @arpabox/tools — pine-lib, pine2js, pine2mq5, pines2pine
│   ├── etoro/                  #   @arpabox/etoro — REST client, WS, execution, backtest
│   ├── tradingview/            #   @arpabox/tradingview — Yahoo data, analyzer, scanner, backtester
│   └── metatrader5/            #   @arpabox/metatrader5 — bridge client, order/position managers
│
├── cli/                        # @arpabox/cli — Commander + Inquirer interactive wizard
│
├── cockpit/                    # Web interface (Cockpit)
│   ├── backend/                #   Hono server (Node.js)
│   └── frontend/               #   Angular 21 SPA
│
├── scripts/
│   ├── platforms/              # Platform config files + MT5 Python bridge
│   │   ├── etoro/config/       #   .env, instruments.json, parameters.json
│   │   ├── metatrader5/        #   config/ + bridge/ (Python micro-service for MT5 SDK)
│   │   └── tradingview/        #   (config placeholder)
│   ├── pines/                  # Indicator source files
│   │   ├── pine/               #   Pine Script (source of truth)
│   │   ├── js/                 #   Transpiled JavaScript
│   │   └── mq5/               #   Generated MQL5
│   └── tools/                  # Utility scripts (clean-logs.ts, clean-caches.ts)
│
├── legacy/                     # Original Python source (read-only reference)
│
└── logs/                       # Structured JSON logs by platform/environment
```

## Three Interfaces, One Tool Layer

| Interface | Location | How to run |
|-----------|----------|------------|
| **CLI Wizard** | `cli/` | `arpabox` (interactive menu) |
| **Cockpit Backend** | `cockpit/backend/` | `npm run dev` (Hono on port 8000) |
| **Cockpit Frontend** | `cockpit/frontend/` | `npm start` (Angular on port 4200) |

## Requirements

- Node.js 18+
- (MT5) Python 3.11+ — only for the MT5 bridge micro-service
- (MT5) MetaTrader 5 terminal on Windows
- (eToro) eToro API keys

## Setup

```bash
# 1. Clone
git clone https://github.com/your-user/arpabox.git && cd arpabox

# 2. Install packages
cd packages/core && npm install && npm run build && cd ../..
cd packages/tools && npm install && npm run build && cd ../..
cd packages/etoro && npm install && npm run build && cd ../..
cd packages/tradingview && npm install && npm run build && cd ../..
cd packages/metatrader5 && npm install && npm run build && cd ../..

# 3. Install CLI
cd cli && npm install && npm run build && cd ..

# 4. Install Cockpit
cd cockpit/backend && npm install && npm run build && cd ../..
cd cockpit/frontend && npm install && cd ..

# 5. (Optional) MT5 bridge — Python micro-service
pip install fastapi uvicorn MetaTrader5 numpy
```

### Credentials

Copy `.env.example` → `.env` in the platform's `config/` folder:

```bash
cp scripts/platforms/etoro/config/.env.example scripts/platforms/etoro/config/.env
cp scripts/platforms/metatrader5/config/.env.example scripts/platforms/metatrader5/config/.env
```

## Usage

### CLI Wizard (interactive terminal)

```bash
arpabox                    # Full interactive menu
arpabox backtest           # Backtest flow
arpabox tools              # Pine tools, cleanup, deploy
arpabox cockpit            # Launch backend + frontend
```

### Cockpit (web UI)

```bash
# Terminal 1 — Backend
cd cockpit/backend && npm run dev    # Hono on :8000

# Terminal 2 — Frontend
cd cockpit/frontend && npm start     # Angular on :4200
# Open http://localhost:4200
```

### Pine Tools (via CLI or @arpabox/tools)

```bash
# Via CLI wizard
arpabox tools

# Via @arpabox/tools directly (from packages/tools/)
npx pine2js convert scripts/pines/pine/ArpaBox_Indicator.pine
npx pine2mq5 convert scripts/pines/pine/ArpaBox_Indicator.pine
npx pines2pine merge
```

## Configuration

`arpabox.toml` at workspace root — shared by all interfaces:

```toml
[general]
default_platform = "etoro"

[backtest]
source = "etoro"           # etoro | yahoo | mt5
symbols = ["GOLD.24-7"]
period = "1m"
count = 1000
capital = 10_000
risk_pct = 0.01
```

Per-platform config lives in `scripts/platforms/<platform>/config/`.

## Migration

The project migrated from Python to TypeScript (April 2026). Original Python source preserved in `legacy/`. See [docs/MIGRATION.md](docs/MIGRATION.md) for full details.

## License

See [LICENSE](LICENSE).
