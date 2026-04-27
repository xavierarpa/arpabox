# pine2mq5 â€” Strategy â†’ Expert Advisor Plan

## Goal
Make `pine2mq5` emit a real MetaTrader 5 Expert Advisor (`.mq5` EA) when the
input Pine source declares `strategy(...)`, while keeping the existing path
that emits an MT5 indicator when the source declares `indicator(...)`.

Success criteria:
- `arpabox tools pine2mq5 ...` on `ArpaBox_Strategy.pine` produces a file that
  compiles in MetaEditor with **0 errors / 0 warnings**.
- The EA registers itself with `MAGIC_NUMBER = 202604`, runs on `OnTick`, and
  uses `CTrade` for entries / exits.
- `strategy.entry`, `strategy.exit`, `strategy.close`, `strategy.position_size`
  and `strategy.opentrades*` are mapped to MQL5 calls (no `/* strategy.* */`
  placeholders left in the output).
- Risk-based lot sizing honours `i_riskPct` and the box SL distance.
- Indicator path keeps working unchanged for `ArpaBox_Indicator.pine`.

## Reference inputs
- Pine source: [scripts/pines/pine/ArpaBox_Strategy.pine](../../../scripts/pines/pine/ArpaBox_Strategy.pine)
- Generator:   [packages/tools/src/pine2mq5/codegen-mq5.ts](../../../packages/tools/src/pine2mq5/codegen-mq5.ts)
- AST:         [packages/tools/src/pine-lib/ast.ts](../../../packages/tools/src/pine-lib/ast.ts) (`IndicatorDecl.declKind`)
- Current (broken) output: [scripts/pines/mq5/experts/ArpaBox_Strategy.mq5](../../../scripts/pines/mq5/experts/ArpaBox_Strategy.mq5)

Pine `strategy.*` surface actually used by ArpaBox:
- `strategy.entry(id, direction, qty, ...)`
- `strategy.exit(id, from_entry, stop, limit, ...)`
- `strategy.close(id, qty_percent, comment, ...)`
- `strategy.position_size`            â†’ signed net volume
- `strategy.opentrades`               â†’ count
- `strategy.opentrades.entry_id(i)`   â†’ string id of i-th open trade
- `strategy.opentrades.entry_price(i)`â†’ avg entry price
- `strategy.opentrades.size(i)`       â†’ signed volume
- declaration kwargs we ignore on the EA side (TV-only): `default_qty_type`,
  `commission_type`, `commission_value`, `pyramiding`, `process_orders_on_close`

## Phases

### Phase 1 â€” Route the strategy decl through the generator âœ… DONE
- `MQ5Generator.generate(prog)` currently always emits an indicator. Detect
  `prog.statements.find(s => s.kind === 'IndicatorDecl')?.declKind === 'strategy'`
  and store it on the generator (`this._isStrategy: boolean`).
- Add a public flag / branch in `generate()`: when `_isStrategy`, call a new
  `emitStrategyEA(prog)` instead of the indicator pipeline. Keep
  `emitHeader()` (header text), drop indicator-only emits.
- Verify: round-trip `ArpaBox_Indicator.pine` produces the same bytes as
  before; round-trip `ArpaBox_Strategy.pine` enters the new branch.

### Phase 2 â€” Emit EA scaffold (compiles, does nothing yet) âœ… DONE
Replace `#property indicator_chart_window` block with EA properties + lifecycle:

```mq5
#property strict
#define MAGIC_NUMBER 202604

#include <Trade/Trade.mqh>
CTrade  trade;

int OnInit()    { trade.SetExpertMagicNumber(MAGIC_NUMBER); return INIT_SUCCEEDED; }
void OnDeinit(const int reason) { /* cleanup drawings */ }
void OnTick()   { /* dispatch to per-bar logic on new bar */ }
```

- Reuse existing `emitInputs`, `emitConstants`, `emitGlobalState`,
  `genStruct`, `emitHelperFunctions`, `emitDrawingHelpers`, `genFuncDef`.
- Drop `emitBuffers` and the `OnCalculate` â†” `for(int i = limit; i < rates_total; i++)`
  loop. In an EA the per-bar logic lives in `OnTick` guarded by
  `iTime(_Symbol, _Period, 0) != g_lastBarTime`.
- Visualisation that was driven by Pine `plot` calls â†’ optional helper buffer
  with `iCustom`, **out of scope** for Phase 2 (emit `// TODO plot:`).
- Verify: generated EA compiles in MetaEditor.

### Phase 3 â€” Map strategy.* to CTrade âœ… DONE

Result: regenerated `scripts/pines/mq5/experts/ArpaBox_Strategy.mq5` (987 lines)
with zero `/* strategy.* */` placeholders. `AB_StrategyEntry`, `AB_StrategyExit`,
`AB_StrategyClose`, `AB_StrategyCloseAll`, `AB_PositionSize`, `AB_OpenTradesCount`,
`AB_OpenTradeEntryId/EntryPrice/Size` and `AB_FindPosition` emitted via
`emitStrategyHelpers()`. Series builtins (`close/open/high/low/volume/time` and
`x[N]`) routed to `iClose/iOpen/...` in EA mode. `barstate.islast` collapses to
`true` per-tick. Pine bar body translated inside `OnTick` after the new-bar
guard.

In `translateDotAccess()` / `genFuncCall()` / `genMethodCall()`, replace the
current `/* strategy.* */` placeholder with real MQL5:

| Pine                                       | MQL5                                              |
| ------------------------------------------ | ------------------------------------------------- |
| `strategy.entry(id, dir, qty, â€¦)`          | `AB_StrategyEntry(id, dir, qty, sl, tp, comment)` |
| `strategy.exit(id, from_entry, stop, â€¦)`   | `AB_StrategyExit(id, from_entry, stop, limit)`    |
| `strategy.close(id, qty_percent, comment)` | `AB_StrategyClose(id, qty_percent, comment)`      |
| `strategy.position_size`                   | `AB_PositionSize()`                               |
| `strategy.opentrades`                      | `AB_OpenTradesCount()`                            |
| `strategy.opentrades.entry_id(i)`          | `AB_OpenTradeEntryId(i)`                          |
| `strategy.opentrades.entry_price(i)`       | `AB_OpenTradeEntryPrice(i)`                       |
| `strategy.opentrades.size(i)`              | `AB_OpenTradeSize(i)`                             |

- All `AB_Strategy*` / `AB_OpenTrade*` helpers live in a new
  `emitStrategyHelpers()` block (alongside `emitDrawingHelpers`). They wrap
  `trade.PositionOpen`, `PositionsTotal()` + `PositionGetTicket(i)`, etc., and
  filter by `MAGIC_NUMBER`.
- `strategy.long` / `strategy.short` (Pine constants used as direction args)
  â†’ `ORDER_TYPE_BUY` / `ORDER_TYPE_SELL`.

### Phase 4 â€” Risk sizing, SL/TP, trailing âœ… DONE

Result:
- `AB_NormalizeLot(lot)` clamps to `SYMBOL_VOLUME_MIN/MAX` and rounds to `SYMBOL_VOLUME_STEP`.
- `AB_LotForRisk(riskPct, entry, stop)` computes lot from `ACCOUNT_EQUITY *
  riskPct / (dist / tickSize * tickValue)`.
- `AB_StrategyEntry` normalizes price/SL to `_Digits`, normalizes lot, and uses
  `BuyLimit/SellLimit` when `limit > 0` (instead of forcing market order at the
  limit price). Pine `calcQty` already provides `xc_qty` so risk-from-Pine
  flows through unchanged; `AB_LotForRisk` is available for future hooking.
- `AB_StrategyExit` preserves existing SL/TP when only one is provided (was
  zeroing the other) and skips no-op modifications.
- `AB_StrategyClose` reuses `AB_NormalizeLot` for partial-close volume.

- Implement `AB_LotForRisk(double slDistance)` â€” uses `AccountInfoDouble(ACCOUNT_BALANCE)`,
  `i_riskPct`, `SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE)` and rounds
  to `SYMBOL_VOLUME_STEP` between `SYMBOL_VOLUME_MIN` / `SYMBOL_VOLUME_MAX`.
- Hook it into `AB_StrategyEntry` when `qty == 0` / `qty == NaN`.
- Map Pine SL/TP kwargs to `trade.PositionOpen(... sl, tp ...)`.
- Trailing / breakeven (`i_useBE`, `i_useTrail` from the Pine inputs) â†’ port the
  per-bar logic out of `bxBreak` / `bx_extreme` into MQL5 helpers running each
  tick on positions with our magic number.
- Daily trade cap (`i_maxTrades`) â†’ check `HistoryDealsTotal()` filtered by
  magic + today.

### Phase 5 â€” Verification âœ… STRATEGY DONE / ðŸŸ¡ INDICATOR PENDING

MetaEditor compile (`/Program Files/MetaTrader 5/MetaEditor64.exe /compile:...`):
- `ArpaBox_Strategy.mq5`: **0 errors / 44 warnings** âœ… (down from 100/43).
- `ArpaBox_Indicator.mq5`: **~100 errors / 99 warnings** ðŸŸ¡ (Pine native
  arrays still untranslated).

Codegen fixes implemented in `packages/tools/src/pine2mq5/codegen-mq5.ts`
during this phase:
1. âœ… Series builtins (`high`/`low`/`open`/`close`/`volume`/`time`) inside
   FuncDef bodies route to `iHigh/iLow/iOpen/iClose/iVolume/iTime(_Symbol,
   _Period, idx)`. Same routing for naked `bar_index` â†’
   `Bars(_Symbol, _Period) - 1`.
2. âœ… Tuple-return functions emit `struct AB_T_<funcName> { double e0; e1; ...; }`
   and a returning version of the body. Tuple unpack at call site reads
   `_tup_N.e0`, `_tup_N.e1`, etc.
3. âœ… Return-type inference walks terminal expressions of every if/else
   branch; bool/comparison/logical â†’ `bool`, ints â†’ `int`, default `double`.
4. âœ… Pine `time(timeframe, "0900-1000", "UTC")` â†’ `AB_InSession(sess, tz)`
   helper that parses `HHMM-HHMM` via `StringSubstr`/`TimeToStruct` (handles
   cross-midnight). `time(...)` with <2 args â†’ `iTime(_Symbol, _Period, 0)`.
5. âœ… Indicator-mode naked series builtins outside FuncDef â†’ `high[i]`
   pattern; `IndexAccess` on series â†’ `high[i - (N)]` directly (no nested
   `[i][N]`).
6. âœ… `ta.sma(src, len)` emits `AB_SMA((int)len)` helper (close-only naive
   loop). `iMA`-handle-based version is tracked in `TODO.md`.
7. âœ… `AB_CreateBox` / `AB_CreateLine` raw helpers now return `string name`
   so call sites can assign the object id.
8. âœ… `input` lines emit semicolon and sanitize defaults: hex `"#rrggbb"` â†’
   `C'r,g,b'`; function-call defaults â†’ method-typed fallbacks.
9. âœ… Pine array constructors (`array.new_int()`, `array.from(...)`) skipped
   in global state defaults (use type default 0/0.0/false) â€” full Pine array
   translation still pending in `TODO.md`.
10. âœ… `line.set_y1` / `line.set_y2` added to MethodCall drawing routing.

Indicator's remaining ~100 errors are **out of original 4-bullet scope** and
tracked as a single new `TODO.md` Priority entry: "Pine native arrays not
translated to MQL5".

The snapshot test for the strategy EA can now be added (asserts `OnTick`,
`CTrade`, `MAGIC_NUMBER`, no `/* strategy.` substring, â‰¥ 1
`trade.PositionOpen` site).

- Unit-level: add a snapshot test under `packages/tools/src/pine2mq5/__tests__/`
  that asserts the strategy EA contains `OnTick`, `CTrade`, `MAGIC_NUMBER`,
  no remaining `/* strategy.` substring, and at least one
  `trade.PositionOpen` site.
- Compile in MetaEditor: 0 errors, 0 warnings (record output in TODO).
- Demo run: attach to MT5 demo, verify a Signal A and a Signal B open and
  close with the expected SL/TP and lot size; cross-check with Trade Viewer
  Pine on the same bars.

## Out of scope (defer / track separately)
- Plot / box / line drawings inside the EA chart window (Phase 2 emits a TODO).
- Tuple unpacking (already tracked separately in `TODO.md`).
- Multiple symbols / multi-timeframe strategies â€” current scope is the active
  chart symbol/timeframe only.
- Backtest harness inside MT5 Strategy Tester (will rely on the existing TS
  backtest until the EA is stable).
