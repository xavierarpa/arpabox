---
name: 'MQL5 ArpaBox'
description: 'MQL5 conventions for ArpaBox indicators and Expert Advisors'
applyTo: '**/*.mq5'
---

# MQL5 — ArpaBox Conventions

## Naming
- Prefix `ArpaBox_` on all file names
- MAGIC_NUMBER = 202604 (shared between EA and Python bot)
- Helper functions prefixed with `AB_` to avoid collisions

## Data Types
- Use `datetime` for timestamps, not `int`
- Use `MqlRates` for candle data, not separate double arrays
- Use `ENUM_TIMEFRAMES` for periods, not raw numeric values

## Indicator Structure
- Indicator buffers clearly named and documented
- Input variables at the top of the file with descriptive comments
- Use `#property indicator_chart_window` or `indicator_separate_window` explicitly

## Expert Advisors
- OnTick() must be lightweight — delegate logic to helper functions
- Validate spread and trading session before trading
- Log with `PrintFormat()` including symbol and timeframe
- Error handling with `GetLastError()` after every trade operation

## Deploy
- Target: `C:\Users\Xavier Arpa\AppData\Roaming\MetaQuotes\Terminal\D0E8209F77C8CF37AD8BF550E51FF075\MQL5`
- Indicators → `MQL5\Indicators\ArpaBox\`
- EAs → `MQL5\Experts\ArpaBox\`
- Recompile in MetaEditor (F7) after every change
