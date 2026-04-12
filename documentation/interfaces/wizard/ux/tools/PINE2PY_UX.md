# pine2py — Convert Pine Script to Python

Transpiles a `.pine` file into executable Python (`.py`) using the `pine_lib` pipeline: Lexer → Parser → AST → Codegen.

---

## Entry

```
? Tool
  > Pine Tools

? What to do?
  > pine2py — Pine → Python
```

---

## Step 1 — Select .pine File

The wizard scans `scripts/pines/pine/` recursively for all `.pine` files.

```
? Input .pine file
  x scripts/pines/pine/ArpaBox_Indicator.pine
    scripts/pines/pine/ArpaBox_Strategy.pine
    scripts/pines/pine/subindicators/BoxEngine.pine
    scripts/pines/pine/subindicators/BubbleEngine.pine
    scripts/pines/pine/subindicators/StructureEngine.pine
    scripts/pines/pine/subindicators/Signals.pine
```

> If no `.pine` files found → error: `"No .pine files found in {pines_dir}"`.
> Paths shown relative to workspace root for readability.

---

## Step 2 — Conversion

Output is automatically placed in `scripts/pines/py/` with `.py` extension.

```
[pine2py] Converting ArpaBox_Indicator.pine → ArpaBox_Indicator.py
✓ Converted → scripts/pines/py/ArpaBox_Indicator.py
```

> No manual output path needed — the wizard calculates it from the pines directory structure.

---

## Pipeline Detail

```
.pine source
   │
   ├── Lexer (pine_lib/lexer.py)     → Token stream
   ├── Parser (pine_lib/parser.py)   → AST (pine_lib/ast_nodes.py)
   ├── Settings (pine_lib/settings.py) → Extracted indicator settings
   └── Codegen (pine2py/codegen.py)  → Python source with embedded settings
```

The generated `.py` imports from `pine2py.runtime` which provides Pine Script built-in functions (`ta.sma`, `ta.rsi`, `math.abs`, etc.) as Python equivalents.

---

## Running the Generated .py

After conversion, the `.py` can be run against candle data to produce an interactive HTML chart:

```
? What to do?
  > pine2py — Pine → Python

# CLI equivalent (not in wizard yet):
python -m pine2py run ArpaBox_Indicator.py --candles candles.json --symbol GOLD --open
```

### Run Flow (CLI only, not yet in wizard)

```
python -m pine2py run <file.py> --candles <candles.json> [--symbol GOLD] [--open]
```

| Flag | Description |
|------|-------------|
| `<file.py>` | Generated Python indicator |
| `--candles` | JSON file with OHLCV data (`{"candles": [...]}` or `[...]`) |
| `--symbol` | Symbol name for chart title (default: `"Symbol"`) |
| `--open` | Open resulting HTML in browser |

Output: `<file>.html` with interactive candlestick chart + indicator overlays.

---

## Underlying Implementation

| Aspect | Detail |
|--------|--------|
| CLI command | `python -m pine2py convert <file.pine> [-o output.py]` |
| Run command | `python -m pine2py run <file.py> --candles <data.json>` |
| Source | `scripts/tools/pine2py/cli.py`, `codegen.py` |
| Runtime | `scripts/tools/pine2py/runtime.py` — Pine built-in function equivalents |
| Engine | `scripts/tools/pine2py/pine_engine.py` — Executes `.py` on candle data |
| Viewer | `scripts/tools/pine2py/pine_viewer.py` — HTML chart generator |
| Shared lib | `pine_lib` (lexer, parser, AST, settings) |
| Environment | `PYTHONPATH` set to `scripts/tools/` for resolution |

---

## Known Issues / TODO

- Generated Python imports `from tools.pine2py.runtime import (...)` — coupled to workspace layout
- Output path hardcoded to `scripts/pines/py/` — should accept `-o` and default next to input
- `run` subcommand not yet exposed in wizard (only `convert`)
- See `scripts/tools/TODO.md` §4, §5 for decoupling plan
