# TradingView Platform

## Purpose

Analysis, scanning, and backtesting tool using Yahoo Finance data. **No live trading** — pure analysis and historical simulation. No broker credentials needed.

**This is an analysis-only platform** — it runs strategy engines on Yahoo data, scans for signals, backtests, and optionally asks an LLM for opinions.

---

## What's Platform-Specific

| Component | What it does | Why it's here (not in core) |
|---|---|---|
| `data.py` | Fetches candles from Yahoo Finance via `yfinance` | Yahoo-specific API, ticker mapping, 4h resampling |
| `analyzer.py` | Runs ArpaBox analysis on Yahoo data | Thin wrapper: fetch candles → `analyze_candles()` |
| `scanner.py` | Multi-symbol screening with signal/trend filters | Watchlist scanning, ASCII report formatting |
| `backtester.py` | Runs backtest on Yahoo data, generates reports | Yahoo data source, HTML charts, comparison tables |
| `llm_analyst.py` | LLM-powered market commentary and debate | Converts `AnalysisResult` → LLM prompts |
| `config.py` | Symbol → Yahoo ticker mapping, watchlist, LLM config | GOLD→GC=F, BTC→BTC-USD, etc. |

## What Comes From Shared Core (`arpabox.*`)

- `analyze_candles()` — runs BoxEngine, BubbleEngine, StructureEngine, generates signals
- `AnalysisResult`, `BoxSnapshot`, `SignalSnapshot` — analysis data types
- `run_backtest_pipeline()` — backtest engine
- `compute_metrics()`, Monte Carlo — backtest statistics
- `LLMAnalyst` base class — Ollama/LLM bridge
- `StrategyParams`, `BacktestParams` — configuration
- `Candle`, `Trend` — data types

---

## CLI Commands

```
# Analysis
python -m tools analyze GOLD BTC ETH         # full ArpaBox analysis
python -m tools analyze GOLD --llm            # analysis + LLM opinion

# Scanning
python -m tools scan                          # scan default watchlist
python -m tools scan --signals-only           # only symbols with active signals
python -m tools scan --trend BULLISH          # filter by trend

# Backtesting
python -m tools backtest GOLD --period 5y     # backtest single symbol
python -m tools backtest GOLD --start 2024-01-01 --end 2025-12-31
python -m tools compare GOLD BTC EURUSD       # side-by-side comparison

# Utilities
python -m tools price GOLD BTC                # latest prices + ranges
python -m tools ask "Is gold overbought?"     # free-form LLM question
python -m tools ask "Setup?" --with-analysis GOLD  # LLM + analysis context
python -m tools debate "Gold will hit 3000"   # debate thesis with LLM
python -m tools commentary GOLD BTC           # market commentary from LLM
```

---

## Configuration

No `.env` or `parameters.json` — config is in `config.py`:

| Config | Value |
|---|---|
| Symbol mapping | `GOLD→GC=F`, `BTC→BTC-USD`, `EURUSD→EURUSD=X`, `SPX500→^GSPC`, etc. |
| Default watchlist | GOLD, BTC, ETH, EURUSD, GBPUSD, SPX500, NSDQ100 |
| MA period | 500 |
| LLM | Ollama at `localhost:11434`, model `llama3.1:8b` |
| LLM min confidence | 0.6 |

---

## Architecture

```
tools/
├── __main__.py      # entry point (python -m tools)
├── main.py          # CLI parser + command handlers
├── config.py        # symbol map, watchlist, ToolsConfig
├── data.py          # Yahoo Finance fetcher (yfinance)
├── analyzer.py      # analyze() wrapper → core analyze_candles()
├── scanner.py       # scan() + ASCII report
├── backtester.py    # backtest + comparison + HTML charts
└── llm_analyst.py   # LLM opinions, debate, commentary
```

---

## Dependencies

```
yfinance       # Yahoo Finance data
pandas         # candle resampling, data manipulation
pydantic       # config models
python-dotenv  # .env loading (for LLM config)
```

---

## Key Differences from eToro / MT5

| Aspect | eToro / MT5 | TradingView |
|---|---|---|
| **Live trading** | Yes | **No** — analysis only |
| **Data source** | Broker API / MT5 terminal | Yahoo Finance |
| **Auth needed** | API keys / MT5 login | None |
| **Execution layer** | OrderManager + PositionManager | None |
| **Agent loop** | `ArpaBoxAgentBase` with cycles | No agent — one-shot CLI commands |
| **LLM usage** | Optional approval gate | Optional analysis/debate/commentary |
| **Extra features** | — | Scanner, compare, debate, commentary, price lookup |

---

## Key Details

- **Symbol mapping**: ArpaBox names (GOLD, BTC) → Yahoo tickers (GC=F, BTC-USD) via `SYMBOL_MAP`
- **4h resampling**: Can fetch 1h candles and resample to 4h bars for multi-timeframe analysis
- **Backtest output**: `logs/tradingview/backtest/{timestamp}/` with per-symbol dirs, `charts.html`, `REPORT.md`
- **Comparison mode**: Backtests multiple symbols, generates consolidated table (Sharpe, drawdown, profit factor, MC ruin probability)
- **LLM integration**: Connects to local Ollama for opinions, debate, commentary — not required for core analysis
- **No execution layer**: No `OrderManager` or `PositionManager` — this platform doesn't trade
