# pine2mq5 — Convert Pine Script to MQL5

Transpiles a `.pine` file into a `.mq5` indicator or Expert Advisor using the same `pine_lib` pipeline as `pine2py`: Lexer → Parser → AST → MQL5 Codegen.

---

## Entry

```
? Tool
  > Pine Tools

? What to do?
  > pine2mq5 — Pine → MQL5
```

---

## Step 1 — Select .pine File

The wizard scans `scripts/pines/pine/` recursively. Only top-level `.pine` files are typically relevant (not subindicators).

```
? Input .pine file
  x scripts/pines/pine/ArpaBox_Indicator.pine
    scripts/pines/pine/ArpaBox_Strategy.pine
```

---

## Step 2 — MQL5 Destination Folder

Determines whether the output is an Indicator or Expert Advisor:

```
? MQL5 destination folder
  > indicators
    experts
```

| Choice | Output path | Use case |
|--------|-------------|----------|
| `indicators` | `scripts/pines/mq5/indicators/<file>.mq5` | Chart indicator with buffers |
| `experts` | `scripts/pines/mq5/experts/<file>.mq5` | Expert Advisor for auto-trading |

---

## Step 3 — Conversion

```
[pine2mq5] Converting ArpaBox_Strategy.pine → ArpaBox_Strategy.mq5
✓ Converted → scripts/pines/mq5/experts/ArpaBox_Strategy.mq5
```

### Chain Offer: Deploy to MT5

After successful conversion, the wizard offers to deploy immediately:

```
? Deploy to MT5 now? (y/N)
```

> Default No — deploy is a separate operation that copies to the MT5 terminal folder.
> If accepted, runs the Deploy flow (see [DEPLOY_MT5_UX.md](DEPLOY_MT5_UX.md)).

---

## Pipeline Detail

```
.pine source
   │
   ├── Lexer (pine_lib/lexer.py)          → Token stream
   ├── Parser (pine_lib/parser.py)        → AST (pine_lib/ast_nodes.py)
   ├── Settings (pine_lib/settings.py)    → Extracted indicator settings
   └── Codegen (pine2mq5/codegen_mq5.py) → MQL5 source code
```

### MQL5 Code Generation Notes

- All functions/variables prefixed with `AB_` (e.g., `AB_IsSwingHigh`, `AB_CreateBox`)
- Magic number: `MAGIC_NUMBER = 202604` (shared between EA and Python bot)
- Uses `datetime` and `MqlRates` for candle access
- Generated header contains ArpaBox branding and version info
- Constants: `PHASE_BUILDING`, `PHASE_CONFIRMED`, `PHASE_BROKEN`, `DIR_UP`, `DIR_DOWN`
- Named objects: `"AB_box_%d"` pattern for chart objects

---

## Underlying Implementation

| Aspect | Detail |
|--------|--------|
| CLI command | `python -m pine2mq5 convert <file.pine> [-o output.mq5]` |
| Source | `scripts/tools/pine2mq5/cli.py`, `codegen_mq5.py` |
| Shared lib | `pine_lib` (lexer, parser, AST, settings) |
| Environment | `PYTHONPATH` set to `scripts/tools/` for resolution |

---

## Known Issues / TODO

- `AB_` prefix not configurable — hardcoded in codegen
- ArpaBox branding in generated header — should be configurable or removed
- Constants hardcoded — should accept `--constants-file`
- Named objects `"AB_box_%d"` → collision risk with multi-indicator charts
- Output path has residual redirect logic for `scripts/pines/pine/ → scripts/pines/mq5/`
- See `scripts/tools/TODO.md` §3, §9 for decoupling plan
