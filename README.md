# ArpaBox

Multi-platform automated trading system. Supports **Etoro**, **MetaTrader 5**, and **TradingView**.

## Workspace Structure

```
arpabox/
├── arpabox.toml                # Global config — all interfaces read this
│
├── cockpit/                    # Web interface (Cockpit)
│   ├── backend/                #   FastAPI — HTTP → subprocess bridge
│   ├── frontend/               #   Angular — browser UI
│   └── terminal/               #   (reserved for future xterm.js)
│
├── scripts/
│   ├── core/arpabox/           # Shared core — strategy, backtest, logging, agent
│   │   └── wizard/             #   Interactive CLI wizard (questionary)
│   ├── platforms/              # Platform-specific bots and agents
│   │   ├── etoro/
│   │   ├── metatrader5/
│   │   └── tradingview/
│   ├── pines/                  # Indicator source files
│   │   ├── pine/               #   Pine Script (source of truth)
│   │   ├── mq5/               #   Generated MQL5
│   │   └── py/                 #   Transpiled Python
│   └── tools/                  # Standalone CLI tools (pine2py, pine2mq5, etc.)
│
└── logs/                       # Structured JSON logs by platform/environment
```

## Four Interfaces, One Tool Layer

All interfaces call the **same underlying scripts** in `scripts/tools/`:

| Interface | Location | How to run |
|-----------|----------|------------|
| **Wizard CLI** | `scripts/core/arpabox/wizard/` | `python -m arpabox` or `arpabox` |
| **Cockpit Backend** | `cockpit/backend/` | `uvicorn cockpit.backend.main:app` |
| **Cockpit Frontend** | `cockpit/frontend/` | `npm start` (→ `localhost:4200`) |
| **Direct CLI** | Terminal | `pine2py`, `pine2mq5`, `pines2pine` |

## Requirements

- Python 3.11+
- Node.js 18+ (for Cockpit frontend)
- (MT5) MetaTrader 5 terminal on Windows
- (Etoro) Etoro API keys

## Setup

```bash
# 1. Clone and create venv
git clone https://github.com/your-user/arpabox.git && cd arpabox
python -m venv .venv && .venv\Scripts\activate   # Windows

# 2. Install packages (editable)
pip install -e scripts/core      # Core + wizard CLI (`arpabox` command)
pip install -e scripts/tools     # Pine tools (`pine2py`, `pine2mq5`, `pines2pine`)
pip install -e cockpit/backend   # Cockpit backend

# 3. Install frontend
cd cockpit/frontend && npm install && cd ../..

# 4. Platform deps (pick one or more)
pip install -r scripts/platforms/etoro/requirements.txt
pip install -r scripts/platforms/metatrader5/requirements.txt
```

### Credentials

Copy `.env.example` → `.env` in the platform's `config/` folder:

```bash
cp scripts/platforms/etoro/config/.env.example scripts/platforms/etoro/config/.env
cp scripts/platforms/metatrader5/config/.env.example scripts/platforms/metatrader5/config/.env
```

## Usage

### Wizard (interactive terminal menu)

```bash
arpabox                    # Full interactive menu
arpabox backtest --quick   # Quick backtest with arpabox.toml defaults
```

### Cockpit (web UI)

```bash
# Terminal 1 — Backend
uvicorn cockpit.backend.main:app --reload --port 8000

# Terminal 2 — Frontend
cd cockpit/frontend && npm start
# Open http://localhost:4200
```

### Platform CLIs

```bash
# Etoro
cd scripts/platforms/etoro
python -m tools bot backtest          # Bot (deterministic)
python -m tools agent backtest        # Agent (with LLM)

# MetaTrader 5
cd scripts/platforms/metatrader5
python -m tools bot backtest
python -m tools agent backtest

# TradingView
cd scripts/platforms/tradingview
python -m tools.main analyze GOLD
python -m tools.main backtest GOLD --period 5y
```

### Pine Tools

```bash
pine2py convert scripts/pines/pine/ArpaBox_Indicator.pine
pine2mq5 convert scripts/pines/pine/ArpaBox_Indicator.pine
pines2pine merge
pines2pine scan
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

## License

See [LICENSE](LICENSE).
