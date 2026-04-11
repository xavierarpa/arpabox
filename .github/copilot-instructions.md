# ArpaBox — Copilot Instructions

## Project
ArpaBox is a multi-platform automated trading system (Etoro, MetaTrader 5, TradingView) with a proprietary strategy based on consolidation box detection, bubbles, and market structure.

## Architecture
- **Shared core** in `scripts/core/arpabox/` — installed as editable package (`pip install -e .`)
- **Platforms** in `scripts/platforms/{etoro,metatrader5,tradingview}/` — each with its own CLI in `tools/`
- **Indicators** in `scripts/pines/` — Pine Script, MQL5 and transpiled Python
- **Logs** in `logs/` — structured JSONs by platform and environment (backtest/demo/real)
- **Documentation** in `documentation/` — theory, pseudocode, screenshots

## Strategy Engines (`strategy/`)
- **BoxEngine** — Detects swings, builds boxes (BUILDING → CONFIRMED → BROKEN), calculates Fibonacci (0.5, 0.618, 0.764)
- **BubbleEngine** — Micro-boxes with lock-break mechanics for trends
- **StructureEngine** — ZigZag over pivots (HH/HL/LH/LL), boxes by structural breakouts
- **Signals** — Signal A (50% retracement + pin bar), Signal B (breakout)

## Code Conventions

### Python
- Python 3.11+, type hints on all functions
- Pydantic v2 for config dataclasses
- httpx for async HTTP
- Names in English, comments in English
- `*ManagerBase` classes in `execution/` are abstract; each platform implements them
- Structured logging: never use `print()`, always use the `logging_arpa/` logger

### MQL5
- `ArpaBox_` prefix on all files
- MAGIC_NUMBER = 202604 shared between EA and Python bot
- Use `datetime` and `MqlRates` for candles, not raw arrays

### Pine Script
- Use `//` for sections and `// ─── SECTION ───` as visual separator
- Input variables at the top of the script

## Trading
- Maximum risk 1% of capital per trade
- Only trade during London (09:00-10:00 UTC) and New York (15:30-16:30 UTC) sessions
- SL at box extreme, open TP with trailing
- Fragmented entries at Fibonacci levels: 0.5, 0.618, 0.764
- MA500 as macro trend filter

## Useful Commands
- Etoro Backtest: `python -m tools bot backtest --period OneDay --count 1000`
- TradingView Analysis: `python -m tools.main analyze GOLD BTC`
- MT5 Deploy: use the "Deploy to MT5" task in VS Code
