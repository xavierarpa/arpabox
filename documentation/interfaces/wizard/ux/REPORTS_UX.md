# Reports -- UX Simulation

Simulation navigating the **Reports** menu in the wizard.

---

## Entry

```
? What do you want to do?
  > Reports
```

---

## Step 1 -- Report Type

```
? What to view?
  > Backtest logs       -- Results from previous backtests
    Compare backtests   -- Side-by-side of 2+ runs  [NEW]
    Operation logs      -- Demo/real trade history   [NEW]
    <- Back
```

> New: previously went directly to backtest logs.
> Now 3 sections: backtest logs, compare, operation.

I select **Backtest logs**.

---

## Step 2 -- Data Source (filter)

```
? From which source?
  > eToro API   (11 logs)
    Yahoo Finance  (3 logs)
    All            (14 logs)
```

> Change: previously said "Platform". Now "Source".
> Shows only sources that have logs. With inline count.
> "All" lists everything mixed, sorted by date.

I select **eToro API (11 logs)**.

---

## Step 3 -- Choose Log

```
? Choose a log:
  > 2026-04-10_1650_1m   GOLD   34t  -$6,608  WR 9%    WARN
    2026-04-10_1649_1m   GOLD   25t  +$1,402  WR 32%   OK
    2026-04-10_1620_5m   BTC    12t  -$800    WR 17%   WARN
    2026-04-08_1414_1m   GOLD   48t  +$3,200  WR 41%   OK
    ...
    <- Back
```

> Improvements vs current:
> - Symbol visible in label
> - P&L with sign and $ formatted
> - OK (positive) / WARN (negative) indicator at end
> - Timeframe in TV notation (1m, 5m) not internal (OneMinute)

---

## Step 4 -- Actions on Log

```
? Log: 2026-04-10_1650_1m  GOLD
  > Open TradeViewer (charts.html)
    Open REPORT.md
    View quick summary
    Open folder in Explorer
    Delete this log
    <- Back
```

### Action: View quick summary (NEW)

```
+------------------------------------------------+
|  Summary: 2026-04-10_1650_1m                    |
|                                                 |
|  Symbol          GOLD                           |
|  Source           eToro API                      |
|  Timeframe        1m                            |
|  Candles          1000                           |
|  Total trades     34                            |
|  Winners          3                             |
|  Losers           31                            |
|  Win Rate         9%                            |
|  Net P&L          -$6,608                       |
|  Max Drawdown     42.3%                         |
|  Sharpe Ratio     -1.82                         |
|                                                 |
+------------------------------------------------+
```

> Reads `summary.json` and displays in Rich table. Without opening browser.

### Action: Delete this log (NEW)

```
WARNING: This will permanently delete:
   logs/etoro/backtest/2026-04-10_1650_OneMinute/

? Delete? (y/N)
```

> Confirmation with default=No. Irreversible.

---

## Flow: Compare Backtests (NEW)

```
? What to view?
  > Compare backtests
```

```
? Select logs to compare (SPACE to toggle, minimum 2)
    [x] 2026-04-10_1650_1m   GOLD   34t  -$6,608  WR 9%
  > [x] 2026-04-10_1649_1m   GOLD   25t  +$1,402  WR 32%
    [x] 2026-04-08_1414_1m   GOLD   48t  +$3,200  WR 41%
    [ ] 2026-04-08_1620_5m   BTC    12t  -$800    WR 17%
```

```
+------------------------------------------------------+
|            Backtest Comparison                         |
|                                                       |
|  Metric           Run A        Run B        Run C     |
|  -----------      ------       ------       ------    |
|  Date             10/04 16:50  10/04 16:49  08/04     |
|  Symbol           GOLD         GOLD         GOLD      |
|  Timeframe        1m           1m           1m        |
|  Trades           34           25           48        |
|  Win Rate         9%           32%          41%       |
|  Net P&L          -$6,608      +$1,402      +$3,200   |
|  Max Drawdown     42.3%        18.1%        12.4%     |
|  Sharpe           -1.82        0.45         1.12      |
|                                                       |
+------------------------------------------------------+
```

> Side-by-side of key metrics. Maximum 5 runs so the table fits.

---

## Flow: Operation Logs (NEW, future)

```
? What to view?
  > Operation logs

? Mode
  > Demo (4 sessions)
    Real (0 sessions)
```

> Similar structure to backtest logs but reads from `logs/{source}/demo/` or `real/`.
> Available when operate.run() generates persistent logs.

---

## Changes vs Current

| Before | Now |
|-------|-------|
| Direct to backtest logs | 3 sections (backtest/compare/operation) |
| "Platform" as filter | "Data source" as filter |
| Only: open charts/report/folder | + inline quick summary + delete log |
| No comparison | Side-by-side multi-run table |
| Internal timeframe (OneMinute) | TV notation (1m) |
| Basic label | Symbol + formatted P&L + OK/WARN indicator |
