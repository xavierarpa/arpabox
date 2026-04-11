---
description: 'Analyzes a financial instrument using the ArpaBox strategy'
agent: agent
tools:
  - run_in_terminal
  - read_file
  - metatrader5/*
  - tradingview/*
---

Analyze the instrument the user specifies using the TradingView platform.

```
cd scripts/platforms/tradingview
python -m tools.main analyze {SYMBOLS} --period {period}
```

If the user specifies `--llm`, add the flag for LLM-enriched analysis.

After execution, read the generated logs in `logs/tradingview/` and present:
- **Macro trend** (MA500): BULLISH / BEARISH / UNDEFINED
- **Active boxes**: state, key levels, Fibonacci levels
- **Bubbles**: current chain, direction
- **Structure**: last pattern (HH/HL/LH/LL), structural boxes
- **Active signals**: type (A/B), entry level, SL, direction
- **Verdict**: whether there's a valid setup to trade and why
