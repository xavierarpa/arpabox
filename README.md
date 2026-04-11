# ArpaBox

Multi-platform automated trading system with a proprietary strategy based on consolidation box detection, bubbles, and market structure.

Supports **Etoro**, **MetaTrader 5**, and **TradingView**.

---

## Features

- **BoxEngine** — Detects swings, builds consolidation boxes (BUILDING → CONFIRMED → BROKEN), calculates Fibonacci levels (0.5, 0.618, 0.764)
- **BubbleEngine** — Micro-boxes with lock-break mechanics for trading trends
- **StructureEngine** — ZigZag over pivots (HH/HL/LH/LL), boxes by structural breakouts
- **Signals** — Signal A (50% retracement + pin bar), Signal B (box breakout)
- **Risk management** — Maximum 1% per trade, SL at box extreme, fragmented entries at Fibonacci
- **Macro filter** — MA500 as trend filter
- **Sessions** — Trades during London (09:00-10:00 UTC) and New York (15:30-16:30 UTC)
- **Bot and Agent modes** — Deterministic Bot or Agent with LLM that analyzes and validates before trading
- **Interactive wizard** — CLI with menu for backtest, trading, reports, and tools
- **Transpilers** — Pine Script → Python, Pine Script → MQL5, sub-indicator merging

---

## Project Structure

```
arpabox/
├── scripts/
│   ├── core/arpabox/          # Shared core (strategy, backtest, logging, agent)
│   ├── platforms/
│   │   ├── etoro/             # Etoro platform (CLI, execution, config)
│   │   ├── metatrader5/       # MT5 platform (CLI, execution, config)
│   │   └── tradingview/       # Analysis tools with yfinance
│   ├── pines/
│   │   ├── pine/              # Pine Script indicators and strategies
│   │   ├── mq5/               # Generated MQL5 indicators and EAs
│   │   └── py/                # Transpiled Python indicators
│   └── tools/
│       ├── pine2py/           # Pine Script → Python transpiler
│       ├── pine2mq5/          # Pine Script → MQL5 transpiler
│       └── pines2pine/        # Merges Pine sub-indicators into one
├── logs/                      # Structured JSON logs by platform and environment
├── documentation/             # Theory, pseudocode, screenshots
└── arpabox.toml               # Global workspace configuration
```

---

## Requirements

- Python 3.11+
- (MT5) MetaTrader 5 terminal installed on Windows
- (Etoro) Etoro API Keys

---

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/your-user/arpabox.git
cd arpabox
```

### 2. Create virtual environment

```bash
python -m venv .venv
# Windows
.venv\Scripts\activate
# Linux/Mac
source .venv/bin/activate
```

### 3. Install core as editable package

```bash
pip install -e scripts/core
```

### 4. Install dependencies for the platform you'll use

```bash
# Etoro
pip install -r scripts/platforms/etoro/requirements.txt

# MetaTrader 5
pip install -r scripts/platforms/metatrader5/requirements.txt

# TradingView (no requirements.txt yet, uses yfinance)
pip install yfinance
```

### 5. Configure credentials

Copy the `.env.example` from the platform and fill in your data:

```bash
# Etoro
cp scripts/platforms/etoro/config/.env.example scripts/platforms/etoro/config/.env

# MetaTrader 5
cp scripts/platforms/metatrader5/config/.env.example scripts/platforms/metatrader5/config/.env
```

**Etoro** (`scripts/platforms/etoro/config/.env`):
```env
ETORO_API_KEY=your_api_key
ETORO_USER_KEY_DEMO=your_demo_key
ETORO_USER_KEY_REAL=your_real_key
```

**MetaTrader 5** (`scripts/platforms/metatrader5/config/.env`):
```env
MT5_ACCOUNT=your_account
MT5_PASSWORD=your_password
MT5_SERVER=your_server
MT5_PATH=               # Optional: path to MT5 terminal
LLM_BASE_URL=http://localhost:11434
LLM_MODEL=llama3
```

---

## Usage

### Interactive Wizard

From the project root:

```bash
arpabox
```

Opens an interactive menu with options for backtest, trading, reports, and tools.

```bash
# Quick backtest with arpabox.toml defaults
arpabox backtest --quick
```

### Etoro

```bash
cd scripts/platforms/etoro

# Bot (no LLM)
python -m tools bot backtest
python -m tools bot demo
python -m tools bot real

# Agent (with LLM)
python -m tools agent analyze
python -m tools agent backtest
python -m tools agent demo
python -m tools agent real
```

### MetaTrader 5

```bash
cd scripts/platforms/metatrader5

# Bot (no LLM)
python -m tools bot backtest
python -m tools bot demo
python -m tools bot real

# Agent (with LLM)
python -m tools agent analyze
python -m tools agent backtest
python -m tools agent demo
python -m tools agent real
```

### TradingView

```bash
cd scripts/platforms/tradingview

# Analyze a symbol
python -m tools.main analyze GOLD

# Analyze multiple
python -m tools.main analyze GOLD BTC EURUSD

# Scan watchlist
python -m tools.main scan

# Backtest
python -m tools.main backtest GOLD --period 5y

# Compare symbols
python -m tools.main compare GOLD BTC SPX500

# Current price
python -m tools.main price GOLD BTC
```

---

## Transpilation Tools

### Pine Script → Python

```bash
python -m pine2py convert scripts/pines/pine/ArpaBox_Indicator.pine
python -m pine2py run scripts/pines/py/ArpaBox_Indicator.py --candles candles.json --symbol GOLD
```

### Pine Script → MQL5

```bash
python -m pine2mq5 convert scripts/pines/pine/ArpaBox_Indicator.pine
```

### Merge Pine Sub-Indicators

```bash
python -m pines2pine merge
python -m pines2pine scan    # View symbols and potential conflicts
```

---

## Configuration

The `arpabox.toml` file at the root contains global defaults:

```toml
[general]
default_platform = "Etoro"

[backtest]
period = "1m"
count = 1000
capital = 10_000
risk_pct = 0.01
max_trades = 3
session = "always"
engines = ["box", "bubble", "structure", "pivot"]
use_cache = true
```

Each platform has its own `config/parameters.json` and `instruments.json` to adjust strategy parameters and instruments to trade.

---

## Strategy Summary

1. **Box detection** — BoxEngine identifies consolidation ranges with swings
2. **Confirmation** — Box transitions from BUILDING to CONFIRMED when meeting criteria
3. **Fibonacci levels** — 0.5, 0.618, and 0.764 are calculated within the box
4. **Signal A** — Price retraces to 50% of the box + pin bar pattern → fragmented entry at the three Fib levels
5. **Signal B** — Box breakout → entry in breakout direction
6. **Management** — SL at the opposite extreme of the box, open TP with trailing stop
7. **Filters** — MA500 to confirm macro trend, London/NY sessions

---

## License

See [LICENSE](LICENSE).
