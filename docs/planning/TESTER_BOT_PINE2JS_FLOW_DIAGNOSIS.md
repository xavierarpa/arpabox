# Tester Bot Pine2JS Flow Diagnosis

Date: 2026-05-03

Scope: diagnostic only. No implementation changes were made. This document reviews the Bot mode in the Cockpit Tester, specifically the flow that selects Pine-to-JS strategy files, runs them through the platform backtesters, feeds market data into the Pine runtime, and opens the generated reports/charts.

## Executive Summary

The Bot Tester flow is currently broken at multiple contract boundaries, not only at the Strategy script dropdown.

The immediate UI symptom is real: the Strategy script input does not detect strategy JS files as strategy files. The backend simply lists every top-level `.js` file under `scripts/pines/js`, so the dropdown includes `indicator`, `library`, and runtime files while also missing strategy files inside subfolders. `pine2js` already emits `PINE_DECL_KIND`; the Tester flow does not consume it.

There is also a hard execution failure for Yahoo/TradingView Bot runs: the backend sends `--strategy`, but the TradingView CLI `backtest` command does not declare that option. A Bot run with Yahoo fails before strategy loading or candle fetching.

Even when using eToro or MT5, where `--strategy` exists, the selected script is not validated as a strategy before execution. If an indicator, library, or `pine-runtime.js` is selected, the runtime either fails late or runs a non-strategy module and returns misleading empty results.

The data and reporting contracts are also misaligned. Platform backtesters fetch candles but do not persist `candles.json`, while the Logs and Trade Viewer APIs only treat symbol folders with `candles.json` as viewable symbols. A run can therefore finish and still produce an empty or unusable chart/report handoff.

Finally, if a Pine strategy actually creates trades, the runtime trade shape does not match the core report generator's expected trade shape. This can produce wrong metrics, missing trade data, or a crash when `generateReport()` tries to serialize trades.

## Current Flow Map

1. Pine source lives in `scripts/pines/pine`.
2. The Pines API can compile a Pine file to JS through `cockpit/backend/src/api/pines.ts`, using `@arpabox/tools/pine2js`.
3. Generated JS files live in `scripts/pines/js` and include `PINE_DECL_KIND` when produced by `pine2js`.
4. Tester config is loaded from `GET /api/backtest/config` in `cockpit/backend/src/api/backtest.ts`.
5. The Tester page reads `config.scripts` and renders them directly in `cockpit/frontend/src/app/pages/tester/tester.component.ts`.
6. Bot mode starts `POST /api/backtest/run/start` with `source`, `symbols`, `strategy`, timeframe, range, capital, risk, max trades, and session.
7. The backend maps the source to a package:
   - `etoro` -> `@arpabox/etoro`
   - `yahoo` -> `@arpabox/tradingview`
   - `mt5` -> `@arpabox/metatrader5`
8. The backend spawns the selected package CLI and passes `--strategy <file>` when a strategy is selected.
9. eToro and MT5 CLIs pass that file to `makeRunPine()` from `packages/tradingview/src/runtime/pine-adapter.ts`.
10. `makeRunPine()` requires `scripts/pines/js/pine-runtime.js` and the selected strategy module, creates a `PineRuntime` with `strategyMode: true`, feeds candle dictionaries, and returns runtime trades/equity.
11. Each platform backtester calls `generateReport()` and `generateConsolidatedReport()` from `@arpabox/core`.
12. The Tester marks the run as done and links to `/logs/<platform>/<runId>/report` and `/logs/<platform>/<runId>/tradeviewer`.

## Finding 1: Strategy Script Discovery Is Untyped

Severity: P0 for the dropdown and user trust.

Evidence:

- `cockpit/backend/src/api/backtest.ts` builds `scripts` with `readdirSync(jsDir).filter(f => f.endsWith('.js') && !f.startsWith('__')).sort()`.
- It does not recurse into `scripts/pines/js/substrategies`.
- It does not read `PINE_DECL_KIND`.
- It does not exclude runtime files.

Current top-level inventory under `scripts/pines/js`:

| File | Actual kind | Should appear in Bot Strategy script picker? |
|---|---:|---:|
| `ArpaBox_BoxEngine_Strategy.js` | `strategy` | yes |
| `ArpaBox_Indicator.js` | `indicator` | no |
| `ArpaBox_Library.js` | `library` | no |
| `ArpaBox_Strategy.js` | `strategy` | yes |
| `pine-runtime.js` | runtime support file | no |
| `substrategies/*.js` | `strategy` | probably yes, but currently missing |

The generated files already contain kind metadata, for example:

- `scripts/pines/js/ArpaBox_Strategy.js` exports `module.exports.PINE_DECL_KIND = "strategy"`.
- `scripts/pines/js/ArpaBox_Indicator.js` exports `module.exports.PINE_DECL_KIND = "indicator"`.
- `scripts/pines/js/ArpaBox_Library.js` exports `module.exports.PINE_DECL_KIND = "library"`.

Root cause: `pine2js` is emitting useful metadata, but `/api/backtest/config` treats the JS folder as a flat filename list rather than as typed generated Pine artifacts.

Consequences:

- The dropdown shows invalid options.
- The default Bot strategy is just the first sorted `.js`, not necessarily the intended strategy.
- Subfolder strategies such as `scripts/pines/js/substrategies/BoxEngine.js` are not discoverable.
- The UI label says "Strategy script", but the API contract is really "any top-level JS file".

Recommended contract:

```ts
interface StrategyScriptInfo {
  path: string;       // e.g. "ArpaBox_Strategy.js" or "substrategies/BoxEngine.js"
  name: string;       // from PINE_SETTINGS.strategy or basename fallback
  kind: "strategy";
  generated: boolean;
}
```

The Tester should receive only `kind === "strategy"` scripts for Bot mode. Indicators should belong to indicator selectors, libraries should stay hidden from execution pickers, and runtime support files should never be selectable.

## Finding 2: Backend Validation Does Not Prove The Script Is A Strategy

Severity: P0 because invalid selections can reach execution.

Evidence:

- `SAFE_SCRIPT = /^[\w\-.]+\.js$/` only checks that the value is a simple top-level JS filename.
- It does not check file existence.
- It does not check `PINE_DECL_KIND`.
- It does not allow subfolder paths, so recursive strategy discovery would require a new safe-path rule.
- `makeRunPine(strategyFile)` directly requires the selected module and assumes `pineMain` plus `PINE_SETTINGS` are present.

Consequences:

- Selecting `ArpaBox_Indicator.js` passes backend validation.
- Selecting `ArpaBox_Library.js` passes backend validation.
- Selecting `pine-runtime.js` passes backend validation but does not provide the expected strategy module shape.
- The error appears late, inside a spawned child process, where the Tester can only show generic console output.

Recommended validation boundary:

1. Backend config should only advertise valid strategies.
2. Run endpoints should re-validate the submitted script against the same typed inventory.
3. `makeRunPine()` should guard at runtime with a clear error if `PINE_DECL_KIND !== "strategy"`, `pineMain` is missing, or `PINE_SETTINGS.strategy` is missing.

## Finding 3: Yahoo/TradingView Bot Execution Fails Before Loading Data

Severity: P0 for Yahoo Bot mode.

Evidence:

The backend `buildCmd()` always appends `--strategy <file>` when a strategy is selected.

The TradingView CLI defines only this backtest option:

```text
Usage: tradingview backtest [options] <symbols...>

Options:
  -p, --period <period>  Data period (default: "5y")
  -h, --help             display help for command
```

Verified command:

```powershell
Set-Location cockpit/backend
node --import tsx -e "import('@arpabox/tradingview').then(m => m.main())" backtest GOLD --strategy ArpaBox_Strategy.js
```

Observed output:

```text
error: unknown option '--strategy'
```

Root cause: `cockpit/backend/src/api/backtest.ts` assumes all source packages expose the same Bot CLI options, but `packages/tradingview/src/main.ts` does not expose `--strategy`, `--count`, `--capital`, `--risk-pct`, `--max-trades`, `--session`, `--range-period`, `--from`, or `--to`.

Consequences:

- Yahoo Bot runs fail before `makeRunPine()` is called.
- The Strategy script dropdown cannot affect Yahoo runs because Yahoo runs do not get that far.
- The backend source configuration advertises Yahoo as enabled for Bot even though the Bot CLI contract does not match the backend request shape.

## Finding 4: Timeframe And Range Semantics Are Not Consistent With Data Fetching

Severity: P0/P1 depending on source.

The Tester sends `period: this.timeframe()` such as `1m`, `1H`, or `1D`.

The backend maps those values to enum-like names:

```ts
'1m' -> 'OneMinute'
'1H' -> 'OneHour'
'1D' -> 'OneDay'
```

This works better for eToro and MT5, whose CLIs accept candle periods like `OneMinute` or `OneHour`.

For Yahoo/TradingView, however, `packages/tradingview/src/backtester.ts` calls:

```ts
fetchCandles(symbol, opts.period ?? '5y', '1d')
```

And `packages/tradingview/src/data.ts` interprets the second argument as a Yahoo lookback period such as `5y`, not as a candle timeframe. Passing `OneMinute` or `OneHour` does not match the period parser, so it falls back to roughly five years of data. The interval is hard-coded to `1d`.

Consequences for Yahoo:

- The Tester timeframe does not control candle interval.
- A `1m` Bot run becomes daily data, not minute data.
- `count` is not used by the TradingView backtester.
- `dates` mode is not wired through the TradingView CLI.
- `range_period` is not wired through the TradingView CLI.

Consequences for eToro and MT5:

- `count` works as a basic count request.
- `range_period`, `from`, and `to` are explicitly ignored by their CLIs today.
- The frontend exposes range modes that are not actually supported equally by every source.

The API already returns `range_capabilities`, but the Tester does not use it to disable unsupported range modes or to reshape the request.

## Finding 5: Platform Backtesters Do Not Persist Candles For Logs Or Trade Viewer

Severity: P0 for "Open Chart" and report detail completeness.

The Logs API defines symbol folders as directories that contain `candles.json`:

```ts
function symbolDirs(dir: string): string[] {
  return readdirSync(dir).filter(f => {
    const sub = resolve(dir, f);
    return statSync(sub).isDirectory() && existsSync(resolve(sub, 'candles.json'));
  });
}
```

The shared core runner has a `saveCandlesForViz()` helper, but the current source-specific backtesters do not use that shared runner:

- `packages/tradingview/src/backtester.ts` fetches candles, runs Pine, and calls `generateReport()`, but does not write `candles.json`.
- `packages/etoro/src/backtester.ts` does the same.
- `packages/metatrader5/src/backtester.ts` does the same.

Consequences:

- `/api/logs/backtests` can list a run summary but report `symbols: []`.
- `has_tradeviewer` can be false even after a successful run.
- `has_report` can be false because it checks only symbol dirs that contain `candles.json`.
- `/logs/<platform>/<runId>/tradeviewer` has no symbols/candles to load.
- `/logs/<platform>/<runId>/report` can load the consolidated summary but lose per-symbol trade/candle context.
- The Tester always shows "Open Chart" after a successful child exit, without checking whether the run is actually chart-viewable.

This is likely to make a run feel like it "worked" in Step 6 and then "failed" in Step 7/8 when the user opens the output.

## Finding 6: Successful Process Exit Can Hide Per-Symbol Failures

Severity: P1.

Each platform `backtestComparison()` catches errors per symbol and appends an `ERROR:` row to the table. The process can still exit with code `0` after all symbols failed inside the loop.

The Tester currently treats the SSE `done` event with `exitCode === 0` as a successful run.

Consequences:

- A Bot run can show `Run finished` even when every symbol row says `ERROR:`.
- The UI has no structured success/failure count per symbol.
- The run may have no usable `summary.json`, no `candles.json`, no trades, and no chart data, while still being marked as done.

Recommended contract: child processes should emit structured run status, for example `completed_symbols`, `failed_symbols`, and `errors`, or return a non-zero exit when no symbols completed.

## Finding 7: Runtime Trades Do Not Match Core Report Trades

Severity: P0 once the strategy actually opens trades.

`PineRuntime` returns `StrategyTrade` objects shaped like this:

```ts
interface StrategyTrade {
  id: string;
  direction: number; // 1 = long, -1 = short
  qty: number;
  entryPrice: number;
  entryTime: number;
  exitPrice: number;
  exitTime: number;
  pnl: number;
  exitReason: string;
  slPrice: number;
  originalSl: number;
  mae: number;
  mfe: number;
}
```

`@arpabox/core` report generation expects `Trade` objects shaped like this:

```ts
interface Trade {
  direction: string; // "LONG" | "SHORT"
  entryPrice: number;
  exitPrice: number | null;
  entryTime: string;
  exitTime: string;
  exitReason: string;
  sl: Array<{ t: string; p: number }>;
  tp: Array<{ t: string; p: number }>;
}
```

The platform backtesters currently cast runtime trades directly:

```ts
trades: pineResult.trades as BacktestResult['trades']
```

Consequences:

- `generateReport()` calls `t.sl.map(...)`; runtime trades do not have `sl`, so trade-producing runs can throw.
- PnL calculations compare `t.direction === 'LONG'`; runtime uses `1` and `-1`, so long/short direction can be misread before serialization.
- The report UI expects JSONL rows with `dir`, `entry`, `exit`, `t_in`, `t_out`, `sl`, and `tp`, but runtime trades need transformation first.
- No-trade runs hide this problem because `serializeTrade()` is never called for an empty trade list.

Recommended boundary: add a single adapter that converts `StrategyTrade` to core `Trade` before metrics and reports. This adapter should normalize direction, time, SL/TP history, PnL, lot size, and point value assumptions.

## Finding 8: Capital, Risk, Max Trades, And Session Are Mostly Not Wired Into The Runtime

Severity: P1 for trust in Tester metadata.

The Tester sends:

- `capital`
- `risk_pct`
- `max_trades`
- `session`

But the runtime execution does not actually consume them in a unified way.

Current behavior:

- `makeRunPine()` creates `new PineRuntime(settings, { strategyMode: true })` without passing `initialCapital` or `pointValue`.
- `PineRuntime` therefore uses default `initialCapital = 10000` and `pointValue = 1`.
- Strategy input values come from `PINE_SETTINGS`; the Tester does not provide strategy input overrides.
- The generated strategy's own `Risk % per trade` input remains at its generated default unless the JS settings file was regenerated with different values.
- eToro and MT5 CLIs accept `--capital`, `--risk-pct`, `--max-trades`, and `--session` only as parity/informational flags according to their comments.
- TradingView CLI does not accept those flags at all.
- The runtime `timeFunc()` is a stub that returns current bar time; it does not implement session membership.
- The generated strategy's session filter input defaults to false, so the Tester session picker does not activate it.

Consequences:

- The UI can show `$10000`, `Risk % 1`, `Max trades 3`, and `Session strict`, but the executed strategy may still use generated defaults or ignore the selected values.
- Capital shown in reports can come from config, while Pine position sizing used runtime defaults.
- Session filtering is not a reliable part of Bot execution today.

## Finding 9: Pine Strategy Quantity Keyword Is Suspicious

Severity: P1, possibly P0 when fragmented entries are enabled.

The Pine source uses `xc_qty=` in `strategy.entry()` calls:

```pine
strategy.entry("SigA_50", strategy.long, xc_qty=xc_qty3, limit=sig_entry)
strategy.entry("SigA", strategy.long, xc_qty=xc_qty)
```

The `pine2js` keyword schema for `rt.strategy.entry` knows `qty`, not `xc_qty`:

```ts
['id', 'direction', 'qty', 'limit', 'stop', ...]
```

Generated JS for non-fragmented entries works by accident because the unknown kwarg is appended as the third positional argument:

```js
rt.strategy.entry('SigA', rt.strategy.long, /*xc_qty*/ xc_qty);
```

Generated JS for fragmented limit entries is worse:

```js
rt.strategy.entry('SigA_50', rt.strategy.long, undefined, sig_entry, /*xc_qty*/ xc_qty3);
```

In the runtime signature, that fifth argument is `stop`, not `qty`:

```ts
entry(id, direction, qty = 1, limit = null, stop = null, ...)
```

Consequences when fragmented entries are enabled:

- Quantity defaults to `1` instead of `xc_qty3`.
- The calculated quantity is interpreted as an entry-order stop value.
- Risk sizing is wrong.
- Pending limit entries can carry nonsensical stop values.

This is probably a Pine source bug (`xc_qty` should likely be `qty`) rather than a general `pine2js` kind-detection issue. The codegen fallback for unknown kwargs makes the bug harder to notice because it does not fail fast.

## Finding 10: `pine2js` Kind Detection Itself Is Not The Main Failure

Severity: informational.

The generator in `packages/tools/src/pine2js/codegen-js.ts` detects `indicator`, `strategy`, or `library` from the parsed declaration and exports `PINE_DECL_KIND`.

The Pines API also has a source-level `detectKind(source)` helper used for `.pine` files.

So the core issue is not that `pine2js` cannot identify strategies. The issue is that the Tester/backtest config path reads generated JS files as filenames only and never loads or parses their metadata.

Still, there are adjacent risks:

- `PINE_DECL_KIND` is runtime metadata, so reading it by `require()` can execute module top-level code. Generated modules appear side-effect-light today, but a safer inventory could parse the last metadata assignment or maintain a manifest at generation time.
- Generated JS can go stale compared to `.pine` source. The Tester does not expose source freshness or compile errors.
- Subfolder imports generated by Pine libraries may need a stable runtime specifier if strategies are allowed from subfolders.

## Likely User-Visible Symptoms

1. The Strategy script dropdown contains invalid entries such as `ArpaBox_Indicator.js`, `ArpaBox_Library.js`, and `pine-runtime.js`.
2. Valid strategy files in subfolders do not appear.
3. Yahoo Bot runs fail quickly with `unknown option '--strategy'`.
4. eToro/MT5 Bot runs can start, but UI inputs such as capital, risk, max trades, session, and range dates do not fully affect execution.
5. Runs can finish with `Run finished` while per-symbol rows contain `ERROR:`.
6. Reports can be missing per-symbol details because `candles.json` is not saved.
7. Trade Viewer can open with no symbols or no chart data.
8. If trades are produced, reports can fail or compute wrong metrics due to runtime/core trade-shape mismatch.
9. Fragmented-entry strategy behavior can be wrong due to `xc_qty` being emitted into the wrong runtime argument slot.

## Prioritized Repair Plan

This is a recommendation section only; no implementation was done.

### P0: Make The Strategy Inventory Typed

- Replace `scripts: string[]` with typed script objects.
- Build inventory recursively under `scripts/pines/js`.
- Exclude `pine-runtime.js` and non-generated support files.
- Keep only `PINE_DECL_KIND === "strategy"` for Bot mode.
- Re-validate the submitted script at run time.
- Decide whether subfolder strategy paths are supported and update safe-path validation accordingly.

### P0: Align CLI Contracts Across Sources

- Either add `--strategy` and the missing Tester flags to `@arpabox/tradingview backtest`, or stop advertising Yahoo as Bot-compatible until the command matches the backend contract.
- Make `period`, `count`, `range_period`, `from`, and `to` mean the same thing across the API and each source package.
- Use source capability metadata in the Tester UI to disable unsupported range modes.

### P0: Persist Candles And Normalize Run Artifacts

- Save `candles.json` for every symbol in every platform backtester.
- Emit a run manifest with mode/source/params.
- Ensure Logs APIs can find symbols, trades, summaries, and candles from the same run folder.
- Do not show "Open Chart" unless the run has chart data.

### P0: Normalize Runtime Trades Before Reports

- Convert PineRuntime `StrategyTrade` objects to core `Trade` objects before metrics/report generation.
- Normalize numeric directions to `LONG`/`SHORT`.
- Convert timestamps to the string format consumed by the report and Trade Viewer.
- Populate `sl` and `tp` arrays or update report contracts to accept scalar SL/TP fields.

### P1: Wire Tester Metadata Into Pine Runtime

- Pass `initialCapital` and `pointValue` into `PineRuntime`.
- Apply strategy input overrides from the Tester request.
- Map Tester `risk_pct` to the strategy input key for `Risk % per trade`.
- Map Tester `max_trades` to `Max trades/day`.
- Decide whether Tester `session` is a platform filter, a Pine input override, or both.
- Implement real session membership in `timeFunc()` before relying on session filters.

### P1: Fix Pine Strategy Quantity Calls

- Review `xc_qty=` in `scripts/pines/pine/ArpaBox_Strategy.pine`.
- If it is intended as Pine's `qty`, rename the keyword to `qty=` in source.
- Add a pine2js smoke test for `strategy.entry(..., qty=..., limit=...)`.
- Consider failing fast on unknown kwargs for known critical built-ins such as `strategy.entry` and `strategy.exit`.

## Verification Notes From This Review

Commands run:

```powershell
Set-Location cockpit/backend
node --import tsx -e "import('@arpabox/tradingview').then(m => m.main())" backtest --help
node --import tsx -e "import('@arpabox/tradingview').then(m => m.main())" backtest GOLD --strategy ArpaBox_Strategy.js
```

Observed:

- `tradingview backtest --help` only exposes `--period`.
- `tradingview backtest GOLD --strategy ArpaBox_Strategy.js` exits with `error: unknown option '--strategy'`.

No real backtest was executed during this review.

## Bottom Line

The dropdown problem is the visible entry point, but the full Bot Tester flow needs a typed contract from generated Pine JS all the way to the report artifacts.

The next robust milestone is not "make the dropdown hide indicators" in isolation. It is: discover only generated strategy modules, validate the selected module at run time, make every source CLI accept the same run contract, persist candles, and normalize Pine runtime trades before report generation.