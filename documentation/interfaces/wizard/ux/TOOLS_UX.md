# Tools -- UX Simulation

Simulation navigating the **Tools** menu in the wizard.

---

## Entry

```
? What do you want to do?
  > Tools
```

---

## Tools Main Menu

```
? Tool
  > Pine Tools        -- Merge, convert Pine scripts
    Deploy to MT5     -- Copy indicators/EAs to MT5
    Clean             -- Logs and caches
    <- Back
```

> Change: "Clean logs" and "Clean caches" merged into a single "Clean" submenu.

---

## Pine Tools

```
? What to do?
  > pines2pine -- Merge SubIndicators into a final .pine
    pine2py    -- Convert Pine -> Python
    pine2mq5   -- Convert Pine -> MQL5
    <- Back
```

---

### pines2pine -- Merge

```
? Action
  > merge -- Merge according to manifest.json
    scan  -- Scan symbols used
```

I select **merge**.

```
[pines2pine] Reading manifest: scripts/tools/pines2pine/manifest.json
[pines2pine] Merging 4 SubIndicators + base...
[pines2pine] Output: scripts/pines/pine/ArpaBox_Indicator.pine OK

? Convert to Python too? (Y/n)
```

> New: after successful merge, offers to chain pine2py automatically.
> Complete workflow: merge -> convert -> ready for backtest.

If I accept:

```
[pine2py] Converting ArpaBox_Indicator.pine -> ArpaBox_Indicator.py
[pine2py] Output: scripts/pines/py/ArpaBox_Indicator.py OK

Convert to MQL5 too? (y/N)
```

---

### pine2py -- Convert Pine -> Python

```
? Input .pine file
  x scripts/pines/pine/ArpaBox_Indicator.pine
    scripts/pines/pine/ArpaBox_Strategy.pine
    scripts/pines/pine/subindicators/BoxEngine.pine
    scripts/pines/pine/subindicators/BubbleEngine.pine
    scripts/pines/pine/subindicators/StructureEngine.pine
    scripts/pines/pine/subindicators/Signals.pine
```

I select **ArpaBox_Indicator.pine**.

```
[pine2py] Converting ArpaBox_Indicator.pine -> ArpaBox_Indicator.py
[pine2py] Output: scripts/pines/py/ArpaBox_Indicator.py OK
```

---

### pine2mq5 -- Convert Pine -> MQL5

```
? Input .pine file
  x scripts/pines/pine/ArpaBox_Indicator.pine
    scripts/pines/pine/ArpaBox_Strategy.pine

? Destination folder in MQL5
  x indicators
    experts
```

I select **ArpaBox_Strategy.pine** -> **Experts**.

```
[pine2mq5] Converting ArpaBox_Strategy.pine -> ArpaBox_Strategy.mq5
[pine2mq5] Output: scripts/pines/mq5/experts/ArpaBox_Strategy.mq5 OK

? Deploy to MT5 now? (y/N)
```

> New: offers direct deploy after conversion.

---

## Deploy to MT5

```
? What to deploy?
  > Everything (Indicators + Experts)
    Indicators only
    Experts only
```

I select **Everything**.

```
? MT5 terminal path: C:/Users/.../MQL5  [from arpabox.toml]
  Correct? (Y/n)
```

```
  ArpaBox_Indicator.mq5 -> .../MQL5/Indicators/ArpaBox/ OK
  ArpaBox_Strategy.mq5  -> .../MQL5/Experts/ArpaBox/    OK

OK 2 file(s) deployed to MT5.
```

> Changes vs current:
> - Option to deploy selectively (indicators/experts/everything)
> - Confirms path before copying
> - Same underlying functionality (shutil.copy2)

---

## Clean

```
? What to clean?
  > Backtest logs
    Operation logs
    Data caches
    Everything
    <- Back
```

I select **Backtest logs**.

```
? From which source?
  > eToro API       (11 logs, 24 MB)
    Yahoo Finance    (3 logs, 8 MB)
    All              (14 logs, 32 MB)
```

I select **eToro API**.

```
WARNING: This will delete 11 backtest directories:
   logs/etoro/backtest/

? Delete? (y/N)
```

> Changes vs current:
> - Mandatory confirmation (previously there was none)
> - Shows count + size
> - Default = No (safety)
> - Separation of backtest logs / operation logs / caches

### Clean caches

```
? From which source?
  > eToro API       (156 files, 12 MB)
    MetaTrader 5     (0 files)
    All              (156 files, 12 MB)
```

```
WARNING: This will delete the eToro API candle cache:
   logs/etoro/cache/

? Delete? (y/N)
```
