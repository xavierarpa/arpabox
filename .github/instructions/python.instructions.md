---
name: 'Python ArpaBox'
description: 'Python conventions for ArpaBox core and platforms'
applyTo: '**/*.py'
---

# Python — ArpaBox Conventions

## Typing and Structure
- Python 3.11+, type hints mandatory in all function signatures
- Pydantic v2 for config and data models
- httpx for HTTP requests (async when possible)
- Never use `print()` — always use the structured logger from `logging_arpa/`

## Naming
- Variables and functions in `snake_case`, classes in `PascalCase`
- Names in English, clarifying comments in English
- Constants in `UPPER_SNAKE_CASE`

## Architecture
- `*ManagerBase` classes in `execution/` are abstract — do not reference them as concrete implementations
- Each platform (Etoro, MetaTrader 5, TradingView) inherits and implements the base managers
- The `arpabox` package is installed as editable: `pip install -e scripts/core`
- Config is loaded from JSON with Pydantic: `StrategyParams`, `SessionParams`, `AgentParams`

## Strategy Engine
- Box states are: `BUILDING` → `CONFIRMED` → `BROKEN`
- Fibonacci levels always in order: 0.5, 0.618, 0.764
- Signal A = retracement to 50% + confirmation pin bar
- Signal B = direct breakout of the extreme

## Trading / Risk
- Maximum risk 1% of capital per trade
- Fragment entries at Fibonacci levels
- SL always at box extreme, never arbitrary
- Validate session (London 09-10 UTC, NY 15:30-16:30 UTC) before trading
