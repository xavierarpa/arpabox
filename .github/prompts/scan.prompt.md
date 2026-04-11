---
description: 'Generates a quick market summary for watchlist instruments'
agent: agent
tools:
  - run_in_terminal
  - read_file
---

Run a watchlist scan to find active signals:

```
cd scripts/platforms/tradingview
python -m tools.main scan
```

Present results in table format with: symbol, trend, active signal (if any), entry level, and priority.

If the user asks to filter by trend, add `--trend BULLISH` or `--trend BEARISH`.
If they only want confirmed signals, add `--signals-only`.
