---
description: 'Runs an ArpaBox backtest and analyzes results'
agent: agent
tools:
  - run_in_terminal
  - read_file
  - list_dir
---

The user wants to run a backtest. Ask them:
1. **Platform**: Etoro or TradingView
2. **Engine**: box, bubble, or structure
3. **Period** (Etoro only): OneMinute, FiveMinutes, FifteenMinutes, ThirtyMinutes, OneHour, FourHours, OneDay, OneWeek
4. **Count** (Etoro only): number of candles (max 1000)
5. **Extra flags**: --risk-pct, --capital, --max-trades

## Commands

**Etoro:**
```
cd scripts/platforms/etoro
python -m tools bot backtest --engine {engine} --period {period} --count {count}
```

**TradingView:**
```
cd scripts/platforms/tradingview
python -m tools.main backtest {SYMBOLS}
```

After execution, find the generated log in `logs/{platform}/backtest/` (most recent folder by timestamp), read the `REPORT.md` file or metrics JSONs, and present a summary with:
- Win rate, Sharpe ratio, max drawdown
- Total trades, winners, and losers
- Equity curve if available
- Improvement recommendations based on results
