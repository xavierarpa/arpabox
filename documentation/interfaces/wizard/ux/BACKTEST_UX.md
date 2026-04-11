# Backtest Wizard -- UX Simulation

Simulation navigating the new customizable backtest flow.

---

## Entry

```
> arpabox
```

```
  Backtest
  Operate
  Reports
  Tools
  Configuration
  Exit
```

I select **Backtest**.

---

## Step 1 -- Data Source

```
? Data source
  > eToro API        -- Public REST, direct OHLCV
    Yahoo Finance    -- Free, no API key (yfinance)
    MetaTrader 5     -- Local MT5 terminal  [requires MT5 open]
```

> Key change: no longer says "Platform". Now says "Data source".
> Backtest execution always uses the **same engine** (`arpabox.backtest.runner`),
> only the candle source changes.

I select **Yahoo Finance**.

---

## Step 2 -- Symbol(s)

Ticker list depends on the source chosen in Step 1.
First option is always **Custom** for manual input.

### If I chose Yahoo Finance:

```
? Symbol(s) to test (SPACE to toggle)
  > Edit Custom -- type manually
    -- Commodities --
    [ ] GOLD          (GC=F)
    [ ] XAUUSD        (GC=F)
    -- Crypto --
    [x] BTC           (BTC-USD)
    [ ] ETH           (ETH-USD)
    [ ] SOL           (SOL-USD)
    -- Forex --
    [x] EURUSD        (EURUSD=X)
    [ ] GBPUSD        (GBPUSD=X)
    [ ] USDJPY        (USDJPY=X)
    -- Indices --
    [ ] SPX500        (^GSPC)
    [ ] NSDQ100       (^NDX)
    [ ] DJI           (^DJI)
    -- Stocks --
    [ ] AAPL
    [ ] TSLA
    [ ] NVDA
    [ ] MSFT
    [ ] AMZN
    [ ] META
    [ ] GOOG
```

### If I chose eToro API:

```
? Symbol(s) to test (SPACE to toggle)
  > Edit Custom -- type manually
    -- Commodity --
    [x] GOLD.24-7     (XAUUSD)
    -- Crypto --
    [ ] BTC           (BTCUSD)
    [ ] ETHUSD
    -- Forex --
    [ ] EURUSD
    [ ] GBPUSD
    -- Index --
    [ ] SPX500        (US500)
    [ ] NSDQ100       (NAS100)
```

### If I chose MetaTrader 5:

```
? Symbol(s) to test (SPACE to toggle)
  > Edit Custom -- type manually
    [ ] XAUUSD        Gold vs USD
    [ ] BTCUSD        Bitcoin vs USD
    [ ] EURUSD        Euro vs USD
    [ ] GBPUSD        British Pound vs USD
    [ ] US500         S&P 500 Index CFD
    [ ] NAS100        Nasdaq 100 Index CFD
```

### If I choose Custom:

```
? Symbol(s) (comma-separated)
  > BTCUSD, XAUUSD, PEPE
```

> The list is loaded from:
> - **eToro**: `scripts/platforms/etoro/config/instruments.json`
> - **Yahoo**: `SYMBOL_MAP` in `scripts/platforms/tradingview/tools/config.py`
> - **MT5**: `scripts/platforms/metatrader5/config/instruments.json`
>
> Grouped by type (Commodity/Crypto/Forex/Index/Stocks).
> If only 1 selected -> single backtest. If N -> multi backtest (loop).

---

## Step 3 -- Indicator and Strategy

```
? Indicator (.py)
  > ArpaBox_Indicator.py
    ArpaBox_Indicator_v2.py

? Strategy (.py)
  > ArpaBox_Strategy.py
    ArpaBox_Strategy_v2.py
```

> Same logic as current. Reads from `scripts/pines/py/`.

---

## Step 4 -- Timeframe

```
? Timeframe
    1m
  > 5m
    15m
    30m
    1H
    4H
    1D
    1W
```

---

## Step 5 -- Data Range

```
? How to define the data range?
  > By number of candles    -- Last N candles
    By period               -- 1d, 1mo, 3mo, 6mo, 1y, 2y, 5y, max
    By dates                -- From/to specific date
```

### Option A: By number of candles

```
? Number of candles
  > 1000
```

### Option B: By period (Yahoo Finance only)

```
? Period
    1d
    5d
    1mo
    3mo
    6mo
  > 1y
    2y
    5y
    max
```

### Option C: By dates (Yahoo Finance and MT5 only)

```
? Start date (YYYY-MM-DD)
  > 2025-01-01

? End date (YYYY-MM-DD)  [empty = today]
  >
```

> Key change: previously only "number of candles" existed.
> Now 3 range modes depending on the source.
