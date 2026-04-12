# Deploy to MT5 — Copy MQL5 Files to MetaTrader 5

Copies compiled `.mq5` indicators and Expert Advisors from the workspace to the MetaTrader 5 terminal data folder.

---

## Entry

```
? Tool
  > Deploy to MT5
```

---

## Step 1 — What to Deploy

```
? What to deploy?
  > Everything (Indicators + Experts)
    Indicators only
    Experts only
```

| Choice | Source files | Destination |
|--------|------------|-------------|
| Everything | Both below | Both below |
| Indicators only | `scripts/pines/mq5/indicators/ArpaBox_Indicator.mq5` | `{mt5}/Indicators/ArpaBox/` |
| Experts only | `scripts/pines/mq5/experts/ArpaBox_Strategy.mq5` | `{mt5}/Experts/ArpaBox/` |

---

## Step 2 — Confirm MT5 Path

The path is read from `arpabox.toml` → `[mt5] terminal_path`.

```
? MT5 terminal path: C:/Users/.../MQL5  [from arpabox.toml]
  Correct? (Y/n)
```

> If `mt5.terminal_path` not configured → error: `"mt5.terminal_path not configured in arpabox.toml"`.
> Future: allow override at this step if user says No.

---

## Step 3 — Execution

```
  ArpaBox_Indicator.mq5 → C:/Users/.../MQL5/Indicators/ArpaBox/  OK
  ArpaBox_Strategy.mq5  → C:/Users/.../MQL5/Experts/ArpaBox/     OK

✓ 2 file(s) deployed to MT5.
```

### Error Cases

```
✗ Not found: scripts/pines/mq5/indicators/ArpaBox_Indicator.mq5
```

> If source file missing → error per file, continues with remaining.
> If no files deployed → `"No files were deployed."`.

---

## Configuration (arpabox.toml)

```toml
[mt5]
terminal_path = "C:/Users/.../AppData/Roaming/MetaQuotes/Terminal/.../MQL5"

[deploy]
mt5_indicators = "Indicators/ArpaBox"
mt5_experts = "Experts/ArpaBox"
```

| Key | Default | Description |
|-----|---------|-------------|
| `mt5.terminal_path` | — (required) | Absolute path to MT5 `MQL5/` data folder |
| `deploy.mt5_indicators` | `Indicators/ArpaBox` | Subfolder inside `MQL5/` for indicators |
| `deploy.mt5_experts` | `Experts/ArpaBox` | Subfolder inside `MQL5/` for Expert Advisors |

---

## Underlying Implementation

| Aspect | Detail |
|--------|--------|
| Source | `scripts/core/arpabox/wizard/tools_menu.py` → `_deploy_mt5()` |
| Copy method | `shutil.copy2()` — preserves metadata |
| Directories | `mkdir(parents=True, exist_ok=True)` — auto-creates if missing |
| File mapping | Hardcoded: `indicators/ArpaBox_Indicator.mq5`, `experts/ArpaBox_Strategy.mq5` |

---

## Proposed Improvements (from WIZARD_TODO.md)

### Selective Deploy
Currently deploys hardcoded file names. The wizard should enumerate all `.mq5` files in `scripts/pines/mq5/` and let the user select.

### Auto-Compile
If MetaEditor is available, compile after copy:

```
metaeditor64.exe /compile:"C:/Users/.../MQL5/Indicators/ArpaBox/ArpaBox_Indicator.mq5"
```

Detection: `Test-Path "$terminal_path\..\metaeditor64.exe"`.
See `WIZARD_TODO.md` §11.

### Path Override
Allow override at runtime if the toml path is wrong, instead of requiring toml edit.

---

## Known Issues / TODO

- File list is hardcoded to 2 files — should dynamically scan `mq5/indicators/` and `mq5/experts/`
- No confirmation step before overwriting existing files in MT5
- No auto-compile after deploy (MetaEditor integration pending)
- No wizard step to select individual files
- See `WIZARD_TODO.md` §11, §12 for enhancement plan
