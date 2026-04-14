# ArpaBox Wizard -- Status and Pending Tasks

> Generated 2026-04-10 -- `launch.json` + `tasks.json` removed

---

## Current State (~70% complete)

| Module | Status | Notes |
|--------|--------|-------|
| Entry point (`cli.py`) | :white_check_mark: 100% | `arpabox` + `python -m arpabox`, loop, 6-option menu |
| Config (`config.py`) | :white_check_mark: 100% | Reads `arpabox.toml`, fallbacks, timeframe mapper |
| Backtest (`backtest.py`) | :white_check_mark: 100% | 8 questions, `--quick`, Rich summary, validators |
| Reports (`logs_menu.py`) | :white_check_mark: 90% | Lists logs, reads summary.json, opens charts/report |
| UI helpers (`ui.py`) | :white_check_mark: 100% | banner, summary_table, success/error/info |
| Operate (`operate.py`) | :hourglass_flowing_sand: 40% | Only bot demo works |
| Tools (`tools_menu.py`) | :hourglass_flowing_sand: 70% | Menus OK, tools decoupled |

---

## Critical Pending (MVP)

### 1. Confirmation for clean logs/caches
- **Problem:** Runs cleanup without asking -> risk of data loss
- **Fix:** `questionary.confirm(f"Delete {n} logs from {platform}?")` before executing
- **Files:** `tools_menu.py` -> clean_logs / clean_caches, `scripts/platforms/clean_logs.py`, `scripts/platforms/clean_caches.py`

### 2. Complete Operate or clean up "[coming soon]"
- **Problem:** Menu shows `real`, `agent analyze`, `agent operate` modes that do nothing
- **Options:**
  - A) Implement real bot + agents (requires underlying code)
  - B) Remove dead options and keep only demo until ready
- **Files:** `operate.py`

### 3. Operate does not ask for engines
- **Problem:** Backtest asks for multi-select of engines, but operate does not -> always uses defaults
- **Fix:** Reuse logic from `backtest.py` to ask for engines in operate
- **Files:** `operate.py`

---

## Important Pending (usability)

### 4. `arpabox init`
- Wizard that generates `arpabox.toml` from scratch with questions
- If toml does not exist, wizard works but does not tell you where to configure
- **Files:** new `wizard/init.py` + register subcommand in `cli.py`

### 5. Override by environment variables
- `ARPABOX_CAPITAL=50000 arpabox` does not work
- Parse `ARPABOX_*` in `config.py -> load_config()`
- Priority: env var > toml > default

### 6. API health checks
- Config only verifies Python packages, not credentials / real connections
- Add: test Etoro login, test MT5 connection, ping yfinance
- **Files:** `cli.py -> _config_menu` or new `wizard/health.py`

### 7. Logs viewer robustness
- `webbrowser.open()` can fail on WSL/remote
- Fallback: `subprocess.Popen(["code", path])` for REPORT.md
- Handle missing/corrupted summary.json

---

## Tools Pending (TOOL_AUDIT)

### 8. Decouple pine2py
- Hardcoded path `scripts/pines/pine/ -> scripts/pines/py/`
- Fixed import: `from tools.pine2py.runtime import ...`
- **Fix:** Accept `--output-dir` and `--import-prefix` as CLI args

### 9. Decouple pine2mq5
- Prefix `AB_` not configurable (`AB_IsSwingHigh`, `AB_CreateBox`, etc.)
- "ArpaBox" branding in generated header
- Fixed constants: `PHASE_BUILDING`, `DIR_UP`
- Named objects: `"AB_box_%d"` -> collision with multi-indicator
- **Fix:** `--prefix`, `--header`, `--constants-file` in CLI

### 10. Decouple pines2pine
- `manifest.json` fully coupled to ArpaBox
- Default: `indicator_name = "Arpa Box Indicator v4"`
- `extra_tail` with hardcoded MA500
- No auto-discovery of SubIndicators
- **Fix:** Dynamic CLI to choose engines without manifest, or auto-scan `subindicators/`

---

## Nice-to-have

### 11. Deploy MT5 auto-compile
- Currently only copies, does not compile
- If MetaEditor available -> `metaeditor64.exe /compile:{file}`
- Detect: `Test-Path "$terminal_path\..\metaeditor64.exe"`

### 12. Quick modes for other flows
- `arpabox operate --quick` -> bot demo with defaults
- `arpabox tools deploy` -> direct deploy without menu

### 13. Bot demo dashboard
- Open question: Bot demo foreground simple or with Rich dashboard?
- Dashboard: open positions, live P&L, recent signals

### 14. Credentials
- `.env` separate? System env vars? Keyring?
- Etoro API key, MT5 login/password/server
- Never in `arpabox.toml`

---

## Pending Decisions (from WIZARD_DESIGN.md)

| # | Question | Status |
|---|----------|--------|
| 3 | Bot demo foreground or background with dashboard? | Undecided |
| 4 | `arpabox init` for initial setup? | Undecided |
| 5 | API/connection health checks? | Undecided |
| 6 | Override by env vars? | Undecided |
| 7 | Credentials in `.env` or env vars? | Undecided |
| 8 | Auto-compile MQL5 post-deploy? | Undecided |

---

## Suggested Work Order

```
1. Clean confirmation  <-- 15 min, high safety value
2. Clean up "[coming soon]" in Operate  <-- decide A or B
3. Engines in Operate  <-- reuse backtest logic
4. arpabox init  <-- new file, ~1h
5. Decouple tools  <-- largest effort, touch 3 CLIs
```
