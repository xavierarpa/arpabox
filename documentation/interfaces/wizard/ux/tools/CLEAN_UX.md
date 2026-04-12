# Clean — Logs & Caches

Deletes backtest/operation log directories and cached candle data files.

---

## Entry

```
? Tool
  > Clean
```

---

## Step 1 — What to Clean

```
? What to clean?
  > Backtest logs       -- Log directories from backtest runs
    Operation logs      -- Demo/real trade session logs
    Data caches         -- Cached candle JSON files
    Everything          -- All of the above
    <- Back
```

> **Current state**: wizard has separate "Clean logs" and "Clean caches" menu items.
> **Proposed**: merge into single "Clean" submenu with categories.

---

## Flow A: Backtest Logs

### Step 2 — Source

```
? From which source?
  > eToro API       (11 logs, 24 MB)
    Yahoo Finance    (3 logs, 8 MB)
    MetaTrader 5     (0 logs)
    All              (14 logs, 32 MB)
```

> Shows inline count + size per source.
> Sources with 0 logs still shown (grayed or with `(0 logs)` label).

### Step 3 — Confirmation

```
WARNING: This will delete 11 backtest directories:
   logs/etoro/backtest/

? Delete? (y/N)
```

> **Mandatory confirmation**, default = No.
> Shows exact path being deleted.
> This is a destructive, irreversible operation.

### Execution

```
  etoro: 11 directories deleted
Done.
```

---

## Flow B: Operation Logs

### Step 2 — Mode

```
? From which mode?
  > Demo   (4 sessions)
    Real   (0 sessions)
    All    (4 sessions)
```

### Step 3 — Source

```
? From which source?
  > eToro API       (3 sessions)
    MetaTrader 5    (1 session)
    All             (4 sessions)
```

### Step 4 — Confirmation

```
WARNING: This will delete 3 demo log sessions:
   logs/etoro/demo/

? Delete? (y/N)
```

> Separate confirmation for demo vs real.
> Real mode gets extra warning: `"WARNING: These are REAL trading logs. This cannot be undone."`

---

## Flow C: Data Caches

### Step 2 — Source

```
? From which source?
  > eToro API       (156 files, 12 MB)
    MetaTrader 5     (0 files)
    All              (156 files, 12 MB)
```

### Step 3 — Confirmation

```
WARNING: This will delete the eToro API candle cache:
   logs/etoro/cache/candles/

? Delete? (y/N)
```

### Execution

```
  etoro: 156 files deleted
Done.
```

---

## Flow D: Everything

Chains A + B + C with a single global confirmation:

```
WARNING: This will delete ALL logs and caches:
   logs/etoro/backtest/          (11 dirs)
   logs/tradingview/backtest/    (3 dirs)
   logs/etoro/demo/              (4 sessions)
   logs/etoro/cache/candles/     (156 files)

Total: 174 items, ~44 MB

? Delete EVERYTHING? (y/N)
```

---

## Underlying Implementation

### Clean Logs

| Aspect | Detail |
|--------|--------|
| Script | `scripts/tools/clean_logs.py` |
| Targets | `logs/{etoro,tradingview,metatrader5}/backtest/` |
| Method | `shutil.rmtree()` per subdirectory |
| CLI | `python clean_logs.py {etoro\|tradingview\|metatrader5\|All}` |

### Clean Caches

| Aspect | Detail |
|--------|--------|
| Script | `scripts/tools/clean_caches.py` |
| Targets | `logs/{etoro,metatrader5}/cache/candles/*.json` |
| Method | `Path.unlink()` per JSON file |
| CLI | `python clean_caches.py {etoro\|metatrader5\|All}` |

### Wizard Integration

| Aspect | Detail |
|--------|--------|
| Source | `scripts/core/arpabox/wizard/tools_menu.py` → `_clean()` |
| Confirmation | `questionary.confirm()` with `default=False` |
| Execution | `subprocess.run()` calling the standalone scripts |

---

## Current vs Proposed

| Before | Now (proposed) |
|--------|----------------|
| Separate "Clean logs" / "Clean caches" menu items | Single "Clean" submenu with categories |
| No count/size shown | Inline count + size per source |
| Confirmation exists (added recently) | Same, with stronger WARNING text |
| No "Everything" option | Global clean with itemized summary |
| No operation log cleaning | Demo/real session cleanup |
| No extra warning for real logs | Extra confirmation for real trading logs |

---

## Known Issues / TODO

- Scripts use `print()` with Spanish text (`"carpetas eliminadas"`, `"archivos eliminados"`) — needs English translation
- No size calculation yet — scripts don't report byte totals
- Operation log cleaning not implemented (scripts only cover backtest + caches)
- "Everything" flow not implemented
- No dry-run mode to preview what would be deleted
