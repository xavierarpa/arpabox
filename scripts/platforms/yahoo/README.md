# Yahoo Finance Data Source

Yahoo Finance data layer has been consolidated into the core package:

```
scripts/core/arpabox/data/yahoo.py
```

This makes it importable by any platform via `from arpabox.data.yahoo import ...`.

## Available Functions

- `fetch_candles(ticker, period, interval)` → `list[Candle]`
- `fetch_candles_range(ticker, start, end, interval)` → `list[Candle]`
- `resample_to_4h(candles_1h)` → `list[Candle]`
- `get_latest_price(ticker)` → `dict | None`
- `resolve_ticker(symbol)` → Yahoo ticker string
- `get_point_value(ticker)` → `float`

## Symbol Mapping

`SYMBOL_MAP` translates ArpaBox instrument names (GOLD, BTC, EURUSD...) to
Yahoo Finance tickers (GC=F, BTC-USD, EURUSD=X...).
