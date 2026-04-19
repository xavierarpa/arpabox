# Wizard Audit — 2026-04-11

`T03` **8 issues. 2 critical, 3 risk, 3 nit.**

## `!` Critical

| # | Tag | File | Line | Issue | Fix |
|---|-----|------|------|-------|-----|
| 1 | `![FX:AP:VL]` | `backtest.py` | L399-403 | `_validate_date` solo valida regex `^\d{4}-\d{2}-\d{2}$`. `"2026-99-99"` pasa | Usar `datetime.strptime(v, "%Y-%m-%d")` en try/except |
| 2 | `![FX:SC:VL]` | `backtest.py` | L310-340 | Custom symbols input sin sanitizar → van directo a `--symbol` args. No es shell injection (list args), pero validar contra `[A-Za-z0-9._/-]+` | Agregar regex guard antes de append a cmd |

## `?` Risk

| # | Tag | File | Line | Issue | Fix |
|---|-----|------|------|-------|-----|
| 3 | `?[FX:AP:RF]` | `config.py` | L200 | `manifest` default → `scripts/tools/pines2pine/manifest.json` — **no existe**. Real: `scripts/pines/pine/manifest.json`. `arpabox.toml` también apunta al path incorrecto | Cambiar default + toml a `scripts/pines/pine/manifest.json` |
| 4 | `?[FX:AP:VL]` | `backtest.py` | L386-392 | `_validate_number` acepta negativos. Capital < 0 y risk < 0 pasan | Capital: `float(v) > 0`. Risk: `0 < float(v) <= 1` |
| 5 | `?[FX:UI:DP]` | `operate.py` | L50-80 | `engines` seleccionados nunca se pasan al subprocess cmd. Dead selection — user elige engines pero no afectan nada | Agregar `--engines` flag al cmd build |

## `~` Nit

| # | Tag | File | Line | Issue | Fix |
|---|-----|------|------|-------|-----|
| 6 | `~[FX:UI:RN]` | `cli.py` | L70-71 | Emoji mojibake: `"�"` en choices "Reportes" y "Herramientas" | Reemplazar con emojis correctos (📋, 🔧) |
| 7 | `~[FX:AP:RF]` | `backtest.py` | L1 | `import re` solo usado en `_validate_date`. Si se refactoriza a `datetime` → import muerto | Remover si se aplica fix #1 |
| 8 | `~[FX:LG:ER]` | `tools_menu.py` | L156 | `_clean` → `subprocess.run(cmd)` sin capturar returncode. No feedback on failure | Capturar `.returncode` y mostrar error/success |

## `i` Cosas bien

- Null checks en cada `.ask()` — abort flow correcto
- `_find_workspace_root` fallback chain (cwd → pkg parents) — sólido
- Config loading graceful cuando falta toml
- `tomllib`/`tomli` compat para <3.11 (aunque `requires-python >= 3.11` lo hace unreachable)
- Subprocess usa list args (no `shell=True`) — buena base de seguridad

## Status

- [ ] Fix #1 — `_validate_date` → datetime
- [ ] Fix #2 — sanitize custom symbols
- [ ] Fix #3 — manifest path
- [ ] Fix #4 — validate ranges (capital > 0, 0 < risk ≤ 1)
- [ ] Fix #5 — pass engines to subprocess
- [ ] Fix #6 — fix emoji encoding
- [ ] Fix #7 — remove dead import (after #1)
- [ ] Fix #8 — capture returncode in `_clean`
