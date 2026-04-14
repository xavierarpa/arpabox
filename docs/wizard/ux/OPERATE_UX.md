# Operate -- UX Simulation

Simulation navigating the **Operate** menu in the wizard.

---

## Entry

```
? What do you want to do?
  > Operate
```

---

## Step 1 -- Data Source

```
? Data source
  > eToro API        -- Public REST, direct OHLCV
    MetaTrader 5     -- Local MT5 terminal  [requires MT5 open]
```

> Same logic as Backtest: "Data source" instead of "Platform".
> Yahoo Finance does not appear here -- it only serves for historical data, cannot trade.

I select **eToro API**.

---

## Step 2 -- Operation Mode

```
? Mode
  > Bot demo         -- Paper trading, no real money
    Bot real          -- Trades with real capital  [requires API key]
```

> Changes vs current:
> - Removed "Agent analyze" and "Agent operate" -- they were dead stubs.
> - If **Bot real** is chosen, verifies that credentials exist
>   (`ARPABOX_ETORO_API_KEY` env var) before continuing.
>   If they do not exist -> error with instructions on how to configure them.

I select **Bot demo**.

---

## Step 3 -- Symbol(s)

```
? Symbol(s) to trade (comma-separated)
  > GOLD
```

> New step. Previously used hardcoded instruments from config.
> Resolves to the source format (eToro instrumentId, MT5 symbol).

---

## Step 4 -- Indicator and Strategy

```
? Indicator (.py)
  > ArpaBox_Indicator.py

? Strategy (.py)
  > ArpaBox_Strategy.py
```

> Same logic as Backtest Step 3.

---

## Step 5 -- Timeframe

```
? Timeframe
    1m
    5m
  > 15m
    30m
    1H
    4H
```

> Only intraday timeframes for live operation. No 1D/1W (does not make sense for bot).

---

## Step 6 -- Trading Session

```
? Trading session
    always   -- no filter, trades 24/7
  > strict   -- London 09-10 + NY 15:30-16:30 UTC
    extended -- London 07-11 + NY 13:30-18 UTC
```

---

## Step 7 -- Capital & Risk

```
? Capital ($)
  > 10000

? Risk per trade (decimal, e.g.: 0.01 = 1%)
  > 0.01

? Maximum simultaneous trades
  > 3
```

---

## Pre-Execution Summary

```
+-----------------------------------------------+
|          Operation Parameters                  |
|                                                |
|  Data source       eToro API                   |
|  Mode              Bot demo                    |
|  Symbol(s)         GOLD                        |
|  Indicator         ArpaBox_Indicator.py        |
|  Strategy          ArpaBox_Strategy.py         |
|  Timeframe         15m                         |
|  Session           strict                      |
|  Capital           $10,000                     |
|  Risk              1.0%                        |
|  Max trades        3                           |
|                                                |
+-----------------------------------------------+

? Execute? (Y/n)
```

---

## Execution

```
[ArpaBox] Bot demo -- eToro API
[ArpaBox] Symbol: GOLD | TF: 15m | Session: strict
[ArpaBox] Ctrl+C to stop the bot and return to menu
```

> Foreground process. Ctrl+C -> returns to main menu.
> No Rich dashboard for now. Direct stdout.

---

## Scenario: Real Bot (future)

```
? Mode
  > Bot real

WARNING: REAL mode -- will trade with real money.
? Confirm execution in REAL mode? (y/N)
```

> Extra mandatory confirmation in real mode. Default = No.
> Requires `ARPABOX_ETORO_API_KEY` or MT5 equivalent.

---

## Changes vs Current

| Before | Now |
|-------|-------|
| "Platform" (Etoro/MT5) | "Data source" (eToro API / MT5) |
| 4 modes (2 dead stubs) | 2 real modes (demo/real) |
| No symbol step | Explicit step |
| No indicator/strategy | .py selection |
| No capital/risk | Configurable |
| No pre-execution summary | Table + confirmation |
| Multi-select engines | Removed (decided by .py) |
