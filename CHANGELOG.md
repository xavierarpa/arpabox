# Changelog

All notable changes to ArpaBox are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
This project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Created `ArpaBox_Library.pine` — shared Pine Script v5 library (assembled output) with pure functions extracted from duplicated code across indicator/strategy submodules
- Created `sublibraries/` source files for `pines2pine` assembly: `SwingDetection.pine`, `BoxMath.pine`, `CandlePatterns.pine`, `Structure.pine`, `Filters.pine`, `Risk.pine`, `Breakout.pine`
- Added "Kill servers" option in CLI wizard cockpit menu — kills processes on ports 4200 and 8000
- Added `legacy-check.instructions.md` — auto-checks `legacy/` Python codebase for context when fixing bugs

### Changed
- Centered sidebar toggle button when collapsed, added "Cockpit" title next to hamburger when expanded
- Added `//@version=5` + `library()` declarations to all 7 sublibrary `.pine` files (`BoxMath`, `Breakout`, `CandlePatterns`, `Filters`, `Risk`, `Structure`, `SwingDetection`) — now correctly detected as `kind: 'library'` by Cockpit Pines page
- Pine parser (`pine-lib`) now recognizes `library()` as `IndicatorDecl` alongside `indicator()` / `strategy()`
- `pines2pine` merger `findBodyStart()` now skips `library()` header lines
- Pine parser now handles `export` keyword as transparent modifier — library files with exported functions/constants no longer crash the parser

### Fixed
- Fixed `buildSettings()` in `cockpit/backend/src/api/pines.ts` — `PINE_SETTINGS` key now uses `detectKind()` (`strategy`/`library`/`indicator`) instead of always emitting `"indicator"`
- Fixed Pines page misclassifying `library()` scripts as indicators — `detectKind()` and `extractIndicatorTitle()` now recognize `library()` as third kind. Frontend adds "Libraries" section with purple badge/icon
- Fixed Pine → JS tool: `generateJS(ast)` called without `settings` → generated JS exported `PINE_SETTINGS` but never declared it → ReferenceError at runtime. Now passes `buildSettings(source)` for proper indicator metadata
- Fixed Pine → MQ5 tool: `subfolder` param from frontend (`indicators`/`experts`) was ignored → MQ5 files written to flat `mq5/` instead of `mq5/indicators/` or `mq5/experts/`
- Fixed Pine input color swatches showing black in Cockpit — backend `extractInputs()` now resolves Pine color expressions (`color.red`, `color.new(...)`, `#hex`) to `#RRGGBB` for HTML color input
- Fixed Pine input "Save Changes" corrupting color values — `replaceInputDefval()` now uses paren-counting instead of `[^,)]+` regex, correctly handles `color.new(color.red, 50)` and writes unquoted hex
- Fixed Clean Caches tool finding 0 files — backend scanned `logs/{platform}/cache/` + `logs/{platform}/candles/` separately instead of correct path `logs/{platform}/cache/candles/`
- Added `simulator` platform to Clean Logs targets — backend, frontend dropdown, and standalone script now include `simulator/backtest/`
- Fixed missing `DIR_UP`/`DIR_DOWN` constants in `sublibraries/CandlePatterns.pine` and `sublibraries/Breakout.pine` — added local `var int` declarations so each sublibrary is self-contained
- Fixed invalid `export` on constants in `sublibraries/BoxMath.pine` — Pine v5 `export` only works on functions; changed `export PHASE_NONE = 0` etc. to `var int PHASE_NONE = 0`
- Fixed MT5 Deploy: scanned only root of `mq5/` (empty) instead of `mq5/indicators/` + `mq5/experts/` subdirs; `data_folder` fallback double-nested `MQL5/MQL5`; ignored `[deploy]` config; now reads subdirs and deploys to `Indicators/ArpaBox/` + `Experts/ArpaBox/`
- Fixed MT5 Deploy response format — returned `{ deployed, errors, total }` but frontend expects `{ exit_code, stdout, stderr }` → showed blank "Exit code:" with no output
- Fixed broken syntax in `PivotEngine.pine` `COL_AB_BROKEN` — missing `color.new()` wrapper
- Fixed all Logs API endpoints to use new per-symbol subdirectory layout (`SYMBOL/candles.json`, `SYMBOL/trades.jsonl`, `SYMBOL/summary.json`, `SYMBOL/pine_artifacts.json`, `SYMBOL/indicator_config.json`) instead of old flat structure
- Fixed `/backtests/:platform/:id/trades` — aggregates trades from all symbol subdirs, injects `symbol` field
- Fixed `/backtests/:platform/:id/tradeviewer/:symbol` — returns `candles`, `pine_artifacts`, `indicator_config` from symbol subdir
- Fixed `/backtests/:platform/:id/all-candles`, `/symbols`, `/instrument-summaries` — read from symbol subdirs
- Fixed indicator config CRUD — reads/writes `SYMBOL/indicator_config.json` instead of `indicator_configs/SYMBOL.json`
- Fixed Pine evaluator `SyntaxError: unexpected token ':'` — JS compilation endpoint now returns `c.text(js)` instead of `c.json({js, source_path})`
- Fixed `PINE_SETTINGS` undefined in compiled JS — added `buildSettings()` in `pines.ts` that extracts indicator title + inputs from Pine source, passes to `generateJS()` so codegen emits `const PINE_SETTINGS = {...}`
- Fixed `pines2pine` merge tool ignoring user-selected source files — backend now passes `req.files[]` to `buildManifestFromFiles()` instead of using output file as manifest input

### Changed
- Documentation cleanup: rewrote `README.md` to reflect TS monorepo architecture (npm setup, Hono backend, CLI commands, pine2js)
- Updated `TODO.md` — removed completed items, updated pytest→vitest, added `packages/` file paths
- Updated `scripts/platforms/etoro/PLATFORM.md` — replaced full Python docs with pointer to `packages/etoro/`
- Updated `scripts/platforms/tradingview/PLATFORM.md` — replaced full Python docs with pointer to `packages/tradingview/`
- Updated `scripts/platforms/metatrader5/PLATFORM.md` — replaced full Python docs with pointer to `packages/metatrader5/` + bridge reference
- Updated `.github/copilot-instructions.md` — architecture now reflects TS packages, Hono backend, CLI, npm commands
- Updated `docs/frontend/UI_PLAN.md` — replaced all `pine2py`/Python references with `pine2js`/JS equivalents
- Updated `docs/wizard/ux/SIMULATOR_UX.md` — replaced Python `.py` strategy references with JS `.js`

### Removed
- Deleted 21 obsolete `.md` files referencing pre-migration Python/FastAPI architecture:
  - `docs/WORKFLOW.md`, `docs/arpabox_theory/STRATEGY_DESIGN.md`, `docs/arpabox_theory/MATH_REFERENCE.md`
  - `docs/frontend/PINE_EVALUATION_PLAN.md`, `docs/frontend/PINE_VIEWER_PIPELINE.md`, `docs/frontend/REPORT_UPGRADE_IDEAS.md`
  - `docs/frontend/REQUIREMENTS.md`, `docs/frontend/ROADMAP.md`, `docs/frontend/TECH_STACK.md`
  - `docs/wizard/WIZARD_TODO.md`, `docs/wizard/ux/WIZARD_UX.md`, `docs/wizard/ux/BACKTEST_UX.md`
  - `docs/wizard/ux/OPERATE_UX.md`, `docs/wizard/ux/LOGS_UX.md`, `docs/wizard/ux/TOOLS_UX.md`
  - `docs/wizard/ux/CONFIG_UX.md`, `docs/wizard/ux/STATUS_UX.md`
  - `legacy/cockpit-backend/README.md`, `legacy/core/README.md`, `legacy/metatrader5/PLATFORM.md`
  - `scripts/platforms/etoro/README.md`
- Removed empty directories: `docs/wizard/ux/tools/`, `scripts/platforms/yahoo/`

### Fixed
- Fixed `pines.component.ts` crash — `pine.variants` accessed without null guard → `pine.variants?.['js']` etc.
- Fixed `pine-detail.component.ts` crash — `d.variants` accessed without null guard → `d.variants ?? {}`
- Fixed `simulator.component.ts` — still referenced `variants['py']` (legacy Python), changed to `variants?.['js']`
- Fixed `logs.ts` routes — frontend calls `/api/logs/backtests/...` but backend had catch-all `/:path{.+}` routes that didn't map to filesystem correctly; added dedicated `/backtests/:platform/:id/...` routes with proper `{platform}/backtest/{runId}` FS path mapping
- Fixed `logs.ts` response shape — `GET /backtests` now returns `{ id, platform, path, has_tradeviewer, has_report, summary }` matching frontend `BacktestRun` interface (was returning `date, period, instruments, total_trades...`)
- Fixed `pines.ts` list response — now returns `{ filename, path, kind, name, input_count, group_count, variants, subfolder }` matching frontend `PineFileInfo` model (was returning `{ path, name, version, title, size, modified, has_js, inputs }`)
- Fixed `pines.ts` detail response — now returns `PineDetail`-compatible shape with `filename, kind, name, source, inputs, variants`
- Fixed `tools.ts` request mapping — `POST /run` now accepts frontend format `{ tool, file, files, output_file, subfolder, target }` alongside legacy `{ id, params }` format
- Fixed `tools.ts` tool ID mismatch — changed `mt5_deploy` → `deploy_mt5` to match frontend tool definitions
- Fixed `tools.ts` `clean_logs`/`clean_caches` to respect `target` platform param from frontend
- Fixed `tools.ts` `/pine-merge-files` endpoint — now returns `{ sources, outputs }` shape matching frontend expectation (was returning flat array)
- Fixed `backtest.ts` `buildCmd()` — added `backtest` subcommand arg for TradingView Commander CLI; removed broken eToro/MT5 paths that called non-existent `backtest()` exports
- Fixed `backtest.ts` — eToro and MT5 backtest sources now return clear error message instead of spawning commands that call non-existent package exports
- Fixed `logs.ts` indicator config CRUD — uses per-symbol JSON files under `indicator_configs/` dir matching frontend `GET/POST/DELETE /:symbol/indicator` calls
- Fixed `logs.ts` rename endpoint — changed from `POST` to `PATCH` and returns `{ id: new_name }` matching frontend expectation

### Changed
- `cockpit/backend/src/api/tools.ts`: replaced Python subprocess execution with native `@arpabox/tools` TS calls (pine2js, pine2mq5, pines2pine) and direct fs ops (clean_logs, clean_caches)
- `cockpit/backend/src/api/backtest.ts`: replaced `execFile('python',...)` with `execFile('node',...)`, scan `.js` instead of `.py` for strategy scripts
- `cockpit/backend/src/api/config.ts`: renamed `python` → `node` in env-check response
- `cockpit/backend/src/api/pines.ts`: removed `pyDir()` helper and `has_py` field from pine listing
- `cockpit/frontend` env-check component: renamed `python` signal → `nodeEnv`, updated template and hint text
- `cockpit/frontend` simulator: `.py` → `.js` in strategy filename mapping (both .ts and .html)
- `cockpit/frontend` backtest: `Strategy (.py)` → `Strategy (.js)` label
- `cockpit/frontend` api.service.ts: `python` → `node` in `EnvCheckResult` interface

### Removed
- `pine2py` tool definition from cockpit frontend tools component
- `.py` variant chip from pines listing component
- `&.py` CSS class from `pines.component.scss` and `pine-detail.component.scss`
- All Python references from cockpit source (`cockpit/**/src/**`)

### Added
- `@arpabox/tools` linked as local dependency in CLI (`file:../packages/tools`) with typed subpath exports for Node16 resolution

### Fixed
- Fixed `findWorkspaceRoot()` in `cli/src/config.ts` — falls back to CLI's own location via `import.meta.url` + `realpathSync` when CWD is outside the project tree

### Changed
- `backtest.ts`: replaced `python -m tools bot backtest` with `node --import tsx` spawning TS platform packages
- `operate.ts`: replaced `python` spawn with `node` spawn for demo bot
- Renamed `python_output_dir` → `js_output_dir` across CLI config, cockpit frontend models, config form, and `arpabox.toml`
- `@arpabox/tools` package.json exports now include explicit `types` conditions for Node16 moduleResolution
- `arpabox.toml`: `python_output_dir` now points to `legacy/pines/py`, added `js_output_dir = "scripts/pines/js"`

### Removed
- All `python` spawn references from `cli/src/` — zero remaining

### Added
- `@arpabox/cli` TypeScript CLI in `cli/` — Commander + Inquirer interactive wizard replacing Python `arpabox.wizard`
  - `backtest` command with 9-step interactive flow (platform, source, symbols, timeframe, range, engines, sessions, summary, confirm)
  - `operate` command for demo trading
  - `cockpit` launcher (backend + frontend)
  - `logs` browser with summary.json parsing
  - `tools` submenu (pine transpilers, MT5 deploy, cache/log cleanup)
- `@arpabox/etoro` TypeScript package in `packages/etoro/` — Phase 5: rate limiter, REST client, WebSocket, instrument cache, order/position managers
- `@arpabox/tradingview` TypeScript package in `packages/tradingview/` — Phase 6: Yahoo data via REST v8, analyzer, scanner, backtester, CLI
- `@arpabox/metatrader5` TypeScript package in `packages/metatrader5/` — Phase 7: bridge client, order/position managers, data downloader, config
- MT5 Python micro-service at `scripts/platforms/metatrader5/bridge/` — FastAPI wrapper around `mt5_client.py` for TS ↔ MT5 SDK communication
- Legacy copies: `legacy/etoro/`, `legacy/tradingview/`, `legacy/metatrader5/` preserving original Python sources
- Full migration documentation at `docs/MIGRATION.md` — architecture, package map, build/run instructions, verified state

### Changed
- Updated `legacy/README.md` with full migration mapping including etoro, tradingview, metatrader5 platforms
- Updated wizard cockpit launcher in `wizard/cockpit.py` — backend now runs `node dist/index.js` (Hono) instead of `uvicorn backend.main:create_app` (FastAPI)

### Removed
- `scripts/core/arpabox/` — migrated to `packages/core/` + `cli/`, originals in `legacy/core/`
- `scripts/platforms/{etoro,tradingview,metatrader5}/tools/` — migrated to `cli/src/commands/`, originals in `legacy/`
- `scripts/tools/{pine_lib,pine2js,pine2mq5,pine2py,pines2pine}/` — migrated to `packages/tools/` (pine2js used instead of pine2py), originals in `legacy/tools/`
- `scripts/core/pyproject.toml` and `scripts/tools/pyproject.toml` — replaced by TS package.json files
- Removed `pine2py` option from CLI tools menu — replaced by `pine2js`/`pine2ts`

### Added
- `@arpabox/core` TypeScript package in `packages/core/` — Phase 1 of Python→TS migration
- Strategy types converted to TS: `Trend`, `Direction`, `BoxPhase`, `Candle`, `Box`, `Signal`, `SignalType`, `FragmentedOrder` in `packages/core/src/strategy/`
- `calculateLotSize()` risk sizing function in `packages/core/src/strategy/risk.ts`
- `inTradingSession()` session filter in `packages/core/src/strategy/session-filter.ts`
- Config schemas with Zod validation (`StrategyParams`, `SessionParams`, `AgentParams`, `BacktestParams`) in `packages/core/src/config.ts`
- `loadParamsAndInstruments()` config loader with core defaults + platform overlay merge
- `OrderManagerBase` and `PositionManagerBase` abstract classes in `packages/core/src/execution/base.ts`
- Structured log type interfaces (`AnalysisLog`, `SignalLog`, `OrderLog`, `PositionLog`, `StateLog`, `ErrorLog`) in `packages/core/src/logging/schemas.ts`
- `legacy/` folder with original Python source files as functional reference — do not modify

### Fixed
- Fixed `__dirname` not defined in ESM in `cockpit/backend/src/config.ts` — replaced with `fileURLToPath(import.meta.url)` + `dirname()` for Node16 ESM compatibility
- Added missing `.js` variant chip in Pines list page — `pines.component.ts` template now shows `.js` badge when JS transpilation exists
- Added `.js` variant chip styling in both `pines.component.scss` and `pine-detail.component.scss`

### Added
- Save simulation as report: button in toolbar saves candles, trades, and summary to `logs/simulator/backtest/` with user-provided name
- View Report button appears after saving — navigates directly to the generated report page
- Backend `POST /api/simulator/save-report` endpoint creates structured log folder with `candles.json`, `trades.jsonl`, `summary.json`
- SL/TP move history tracking: every drag of SL/TP on open trades records `{bar, price}` in `sl_history`/`tp_history` arrays, saved as full SL/TP arrays in `trades.jsonl`
- Manual trading mode in Simulator: "Take Trade" button opens floating order panel with Long/Short toggle, SL/TP price inputs, Risk %, auto-calculated lot size and RR ratio
- Draggable SL/TP price lines on chart during trade setup — drag to adjust, values sync with trade panel
- Entry/SL/TP horizontal price lines on chart (blue/red/green dashed) for both pending and open trades
- Close button on open manual trades in trade log
- Manual trade lifecycle: place → live P/L tracking → auto-close on SL/TP hit or manual close
- Draggable trade panel header — panel can be repositioned within chart area
- Potential loss/profit ($) displayed next to SL/TP fields in trade panel
- Money amounts shown on SL/TP chart price line titles (e.g. `SL ($100.00)`, `TP (+$200.00)`)
- Open trades now allow SL/TP editing by dragging price lines on chart
- Drawing tools in Simulator — reuses Trade Viewer's DrawingManager and toolbar/objects panel components (trend lines, horizontal lines, rectangles, Fibonacci, etc.)
- Pine indicator overlay in Simulator — select from available Pine indicators, evaluate progressively as simulation advances, toggle visibility and configure inputs via shared PineInputEditor
- Keyboard shortcuts in Simulator: Ctrl hold for magnet, Ctrl+Z/Ctrl+Shift+Z for undo/redo, Delete for selected drawing, Escape to deselect/cancel, 1-6 for tool selection

### Fixed
- Objects panel in Simulator no longer keeps 200px width when collapsed — removed parent hardcoded width, component controls own size (40px collapsed / 200px expanded)

### Changed
- Redesigned Simulator config screen layout: removed `max-width: 900px`, fills viewport height with 2-column flex (left: Data Source + Strategy + Trading Params + Strategy Settings, right: Symbol), no scroll on desktop, collapses to single column on narrow screens
- Session and Max Trades fields hidden in Manual strategy mode — only shown when a Pine strategy is selected
- Removed topbar and footer from cockpit layout — sidebar toggle button moved to top of sidebar, backend status dot moved to bottom of sidebar with tooltip
- Restructured Simulator into two-screen layout: config screen (two-column with Data Source, Symbol, Trading Params, Strategy, Strategy Settings) and simulation screen (toolbar + chart + results + trade log)
- Reordered Simulator config: Data Source now appears before Symbol
- Strategy Settings panel moved to config screen (right column) instead of inline below strategy selector
- Moved Strategy selector to left column right after Symbol in Simulator config
- Trading Parameters section now always visible (including manual mode) — needed for data cache toggle and other settings

### Fixed
- Simulator save-report now writes `worst_instrument_drawdown_pct` and `avg_sharpe_ratio` in summary.json — matches backtest log format expected by Report component
- `buildStatCards` in `backtest-charts.util.ts` now uses `?? 0` for `worst_instrument_drawdown_pct` and `avg_sharpe_ratio` — prevents crash when fields missing
- `BacktestMetrics` model: `worst_instrument_drawdown_pct` and `avg_sharpe_ratio` now optional — simulator reports don't compute these
- Chart price scale now has 10% top/bottom margins — prevents candles stretching to full height on few-candle views (simulator start/reset)
- Chart `autoscaleInfoProvider` enforces minimum visible price range (0.3% of price) — 1-candle start no longer fills 100% chart height
- Simulator chart time scale now shows minimum 50 bars of logical range — prevents extreme horizontal zoom on first few candles
- Trade panel position now persists across open/close — saved before hiding, restored on reopen
- SL/TP drag threshold now pixel-based (~10px) instead of price-percentage — prevents accidental drag when clicking far from lines
- Manual trade exit markers now only appear when simulation reaches the exit bar — reset no longer shows premature exits
- Simulator playback controls (pause/stop/reset) now reliably stop playback — `play()` clears any orphaned interval before creating new one
- "Take Trade" button now auto-pauses playback when opened
- `runSimulation()` stops any active playback before starting new run
- SL/TP drag now picks nearest line instead of always matching SL first — fixes TP drag becoming SL drag
- TP chart price line title now refreshes when SL is moved (lot size → TP money recalculation)
- SL/TP line drag no longer conflicts with chart panning — uses capture phase + stopImmediatePropagation
- SL/TP defaults now based on visible price range (~15%) instead of fixed 0.5%, preventing values outside chart view
- Wider drag threshold (0.4% vs 0.2%) + ns-resize cursor feedback when dragging SL/TP lines
- Simulator progress bar styled white instead of default blue
- Simulator trade markers now match TradeViewer style: white dashed connector lines from entry→exit with directional arrows (no more circles)
- Simulator trade log shows live P/L for open trades, updating candle-by-candle in real time
- Added MFE (Max Favorable Excursion) and MAE (Max Adverse Excursion) columns to Simulator trade log, displayed in R multiples
- Simulator defaults to "Manual" mode (no strategy) — can run simulation with just candles
- Strategy dropdown now filters to strategy-only scripts (excludes indicator .py files) using pine `strategy()` declaration detection

### Fixed
- Fixed corrupted HTML template in `simulator.component.html` — broken close-trade button markup restored
- Fixed truncated strategy trade exit marker push in `simulator.component.ts` — missing `text` property and closing braces
- Fixed duplicate `_updateChartToBar` call in `runAll()` with missing closing parenthesis
- Fixed garbled code after manual trade connector lines section — duplicate marker/sort/push blocks removed
- Fixed Simulator candles not rendering — eToro API returns descending candles; added `candles.sort(key=lambda c: c.timestamp)` in `simulator.py` to ensure ascending order for lightweight-charts
- Fixed Simulator chart candles invisible during playback — added `fitContent()` on first bar and `scrollToRealTime()` on subsequent bars
- Fixed Simulator trade log and stats not updating during playback — added `ChangeDetectorRef.markForCheck()` in `setInterval` to trigger OnPush change detection
- Trade log always visible in simulation screen with empty state placeholder
- Chart now renders candles progressively bar-by-bar during playback instead of showing all at once
- Volume series also updates progressively alongside candles

### Removed
- Removed `pine2ts` transpiler — unused dead weight (output never consumed by backtest, simulator, or frontend)
- Removed `scripts/pines/ts/` generated output directory
- Removed `docs/wizard/ux/tools/PINE2TS_UX.md`

### Added
- Simulator UX design document in `docs/wizard/ux/SIMULATOR_UX.md` — bar-by-bar Pine strategy testing playground with live chart, dynamic settings, and trade log
- Simulator backend API (`cockpit/backend/api/simulator.py`) — GET /simulator/config + POST /simulator/run endpoints with direct Python execution (zero disk writes, no log creation)
- Simulator frontend page (`cockpit/frontend/src/app/pages/simulator/`) — signal-based Angular component with symbol picker, strategy selector, dynamic Pine input settings, playback controls (play/pause/step/speed), live chart via ChartManager, results bar, and trade log
- Simulator route and nav item in cockpit frontend
- Collapsible Objects panel in Trade Viewer — chevron button to hide/expand
- "Toggle all visibility" button in Objects panel header (between clear and download)
- `DrawingManager.toggleAllVisibility()` method

### Changed
- Moved "Clear all drawings" button from toolbar to Objects panel header; styled red (`--ab-loss`)

### Fixed
- Fixed Trade Viewer symbol dropdown not reflecting query param selection — `[value]` on `<select>` doesn't re-sync when options appear later; added `[selected]` on each `<option>` for correct initial selection
- Fixed Trade Viewer always showing first alphabetical symbol (AAPL) instead of intended one — `onSymbolChange` now syncs `?symbol=` query param to URL; initial load already reads it
- Fixed pine `inputInt`/`inputFloat` group detection in `pine-runtime.ts` — transpiled calls pass `minval` before `group`, so the first-string scan now finds the group arg regardless of position
- Fixed symbol chip colors not applying — switched from `[class]` to `[ngClass]` + `::ng-deep` for mat-chip text label color (green=profit, red=loss)
- Fixed disabled chip tooltip — wrapped disabled `mat-chip-option` in `<span matTooltip>` since disabled elements don't fire mouse events
- Fixed instrument table sorting — `sortState` was plain property, not a signal, so `rows` computed never recomputed on sort click
- Fixed instrument table dark theme — added `::ng-deep` overrides for mat-table background, header, cell, and border colors
- Fixed instrument table row clickability — only symbol column is now a clickable link (`<a>` with accent color), removed `clickable-row` from all rows
- Fixed Monte Carlo cards dark theme — `--ab-card-bg` fallback changed from `#1e1e2e` to `#0a0a0a` matching `--ab-surface`
- Fixed pine `inputInt`/`inputFloat` group detection in `pine-runtime.ts` — transpiled calls pass `minval` before `group`, so the first-string scan now finds the group arg regardless of position
- Fixed Trade Viewer infinite "Loading chart data..." when `buildChart()` throws — wrapped `next` callback in `try/finally` so `loading.set(false)` always runs
- Fixed BTC chart crash due to duplicate timestamps on DST transitions — added `deduplicateRawCandles()` in `chart-manager.ts`, also deduplicates Pine plot data and stores deduped candles for Pine evaluation
- Fixed eToro API 422 in simulator — added missing `x-request-id` header (UUID) to direct httpx call in `simulator.py`

### Added
- `GET /backtests/{platform}/{run_id}/instrument-summaries` endpoint in `logs.py` — returns all per-symbol `summary.json` in one call
- `InstrumentSummary`, `InstrumentMetrics`, `MonteCarlo` interfaces re-added to `backtest.models.ts` for per-instrument API data
- `getInstrumentSummaries()` method in `api.service.ts`
- `InstrumentTableComponent` — sortable comparison table of all instruments with click-to-filter
- `MonteCarloCardsComponent` — stat cards for MC simulation results (median/P5/P95 equity, P(ruin), median DD)
- Symbol chip bar in report page — `MatChipListbox` with "All" + per-symbol filtering via `?symbol=` query param
- MAE/MFE charts and Duration chart wired into report template
- Per-symbol stat cards with Sharpe, Max DD, Risk of Ruin, Kelly when single symbol selected
- Per-symbol Trade Viewer link button in report header

### Changed
- `report.component.ts` — refactored to support symbol filtering, instrument summaries loading, computed filtered trades
- `report.component.html` — added chip bar, instrument comparison table, MC panel, MAE/MFE/Duration sections, conditional per-symbol views

### Removed
- Removed `per_instrument` embedding from consolidated `summary.json` — per-instrument data now only in subfolder files (`report.py`, `logs.py` API, `backtest.models.ts`)
- Removed orphaned `InstrumentSummary`, `InstrumentMetrics`, `MonteCarlo` interfaces from `backtest.models.ts`
- Removed deprecated `indicator` field from backtest form, API request model, and command builders — CLIs only accept `--strategy`

### Added
- `trade-derive.util.ts` — `deriveTrade`/`deriveTrades` utility to compute pnl, r_multiple, sl_initial, sl_final from source-only trade data
- `DerivedTrade` interface extending `BacktestTrade` with computed fields in `backtest.models.ts`
- `SlMove` and `TpMove` interfaces in `backtest.models.ts`
- Indicator config auto-save/restore in Trade Viewer — `indicator_config.json` + `pine_artifacts.json` persisted per symbol in backtest folder
- `buildDurationData`, `buildMaeMfeData`, `buildMaeMfeScatterData`, `ScatterPoint` exports in `backtest-charts.util.ts` — fixes broken duration/MAE-MFE report sections

### Fixed
- Fixed `instrument-table.component.ts` crash when `profitFactor`/`sharpe`/etc. are null from backend — added `?? 0` fallback on all nullable metrics
- `runner.py` — `AttributeError: 'Trade' object has no attribute 'pnl'`; added `_trade_raw_pnl()` helper for console output and LLM summary
- `pines.py` — `_detect_kind` and `_extract_name` scanned only first 30 lines; Pine files with long headers (e.g. BoxEngine.pine) showed "Unknown" name and wrong kind. Removed artificial limit
- `pines.component.scss` — Fixed title/kind-badge overlap in pine cards; added bottom padding to card content
- `tradingview/backtester.py` — same `t.pnl` fix with inline `_raw_pnl()` helper
- Symbol chips for instruments with 0 trades now disabled with tooltip "0 trades" instead of being selectable
- Monte Carlo section hidden when selected instrument has 0 trades (was showing meaningless initial_capital echo)
- `logs.py` — `/backtests/{platform}/{run_id}/summary` fallback now builds full consolidated shape (metrics, trade_stats, per_instrument) matching `BacktestSummary` interface
- `report.py` — `generate_consolidated_report` no longer reads `t["pnl"]` from trades; computes PnL from source fields (`dir`, `entry`, `exit`, `sl`)
- `report.component.ts` — subtitle computed uses optional chaining on `s.metrics`/`s.period`
- `backtest-charts.util.ts` — `buildStatCards` handles `profit_factor` as string ("Infinity") and missing `trade_stats`

### Changed
- Redesigned `trades.jsonl` format to store only 7 source fields + sl[]/tp[] arrays; derived fields computed on read
- `Trade`, `SlMove`, `TpMove` dataclasses in `backtest/types.py` rewritten for source-only model
- `runner.py` — StrategyTrade→Trade conversion builds sl_moves array from original_sl + sl_price
- `report.py` — new `_serialize_trade()` writes source-only JSONL rows; `_derive_trade_stats()` computes be_count/trail_count from sl arrays
- `logs.py` — sort key changed from `entry_bar` to `t_in`
- `backtest.models.ts` — `BacktestTrade` reduced to 7 source fields + sl/tp arrays; `TradeStats` simplified to `sl_moved_to_be` + `sl_trailed`
- `backtest-charts.util.ts` — all chart builders updated to use `DerivedTrade`
- `trade-table.component.ts` — columns updated for new fields (dir, sl_initial, t_in/t_out duration)
- `report.component.ts/html` — uses `deriveTrades()`, removed duration/mae-mfe chart sections
- All 7 report section components updated from `BacktestTrade` → `DerivedTrade`
- `trade-viewer.component.ts` — loads summary for capital, calls `deriveTrades()`, updated field refs (direction→dir)
- `trade-viewer.component.html` — updated trade info overlay (dir, sl_initial, removed bars_held)
- `chart-manager.ts` — updated to `DerivedTrade`, iterates sl[] array for price lines, field mappings (t_in/t_out/dir)

### Removed
- `buildDurationData`, `buildMaeMfeData`, `buildMaeMfeScatterData` from `backtest-charts.util.ts`
- Duration chart, MAE/MFE chart, MAE/MFE scatter components from report page
- `GET/POST/DELETE /backtests/{platform}/{run_id}/{symbol}/indicator` endpoints in `logs.py`
- `getIndicatorConfig`, `saveIndicatorConfig`, `deleteIndicatorConfig` methods in `api.service.ts`
- `IndicatorConfig` interface in `trade-viewer.models.ts`
- Auto-restore: switching symbol restores previously saved indicator (pine + input overrides)
- Debounced auto-save (500ms) after every pine evaluation
- `indicator_config` field returned in `/tradeviewer/{symbol}` endpoint
- `pine2js` transpiler tool in `scripts/tools/pine2js/` — converts Pine Script v5 directly to JavaScript (CJS), bypassing the previous .ts→esbuild→.js pipeline
- `pine2js` registered in `pyproject.toml` entry points, backend `TOOL_REGISTRY`, and frontend Tools page
- `pine2js` entry in wizard docs `TOOLS_UX.md`
- `js` variant detection in `_check_variants()` and `_variant_dirs()` in `pines.py`
- `runtime.js` — CJS-bundled JS runtime compiled from `pine2ts/runtime.ts` via esbuild

### Changed
- `GET /api/pines/js/{path}` endpoint now compiles `.pine→.js` via `pine2js` directly instead of `.ts→.js` via esbuild
- Trade Viewer pine dropdown now filters by `kind === 'indicator'` instead of `variants['ts']`
- Removed `subprocess` import from `pines.py` (esbuild compilation replaced by in-process pine2js)

### Removed
- Stopped generating `charts.html` — frontend replaces it entirely
- Stopped generating `REPORT.md` (consolidated) and per-instrument `report.md` — frontend replaces them
- Stopped generating `pine_settings.json` per instrument — no longer needed without `charts.html`
- Stopped generating root-level `trades.jsonl` — duplicate of per-instrument trades
- Removed `/backtests/{platform}/{run_id}/report` API endpoint from cockpit backend
- Removed `has_tradeviewer` and `has_report` flags from backtest list API
- Removed `pine_settings` field from tradeviewer API response
- Removed charts/report options from wizard logs menu
- `visualize.py` is now dead code (no callers)
- Removed indicator selection prompt from wizard backtest flow — backtests use default indicator, only strategy selection remains
- Removed `--indicator` flag from wizard-generated eToro CLI command
- Decoupled `_save_pine_artifacts()` from backtest pipeline — no longer runs automatically during `run_backtest_pipeline()`
- Removed `indicator_file` parameter from `run_backtest_pipeline()` and `run_backtest()` in etoro CLI
- Removed `--indicator` CLI argument from eToro backtest command
- `_save_pine_artifacts()` in `runner.py` is now dead code (no callers)
- Deleted `backtest/visualize.py` (~2900 lines dead code)
- Deleted `_save_pine_artifacts()` from `backtest/runner.py` (~100 lines dead code)
- Removed `BacktestDefaults.indicator` field from `wizard/config.py`

### Added
- Pine indicator selector + input editor in Trade Viewer — dropdown to pick any pine with a `.ts` variant, live in-browser evaluation via `PineEvaluatorService`, and collapsible input editor panel
- `PineEvaluatorService` in `cockpit/frontend` — loads compiled `.js` pine modules, executes `pineMain()` bar-by-bar via `PineRuntime`, converts results to `PineArtifacts`
- `PineInputEditorComponent` shared component — reusable grouped input form (bool/int/float/string/color/session) with reset-to-defaults
- `GET /api/pines/{path}/js` backend endpoint — serves compiled JS for pine files, on-demand esbuild compilation when `.js` is missing or stale
- `getPineJs()` method in `api.service.ts`
- `@pine-runtime` path alias in Angular tsconfig for direct import of `pine-runtime.ts`
- Pine Evaluation Plan analysis doc in `docs/frontend/PINE_EVALUATION_PLAN.md` — deep analysis of current pipeline failures, runtime mismatch, and three options (backend .py eval, pine2js tool, or fix current)
- Pine Viewer Pipeline design doc in `docs/frontend/PINE_VIEWER_PIPELINE.md` — full architecture for indicator selection + input editing in Trade Viewer
- Karpathy-inspired coding guidelines in `.github/instructions/karpathy.instructions.md` — four principles: Think Before Coding, Simplicity First, Surgical Changes, Goal-Driven Execution

### Fixed
- Fixed `LOGS` path in `clean_logs.py` and `clean_caches.py` — `.parent.parent` resolved to `scripts/` instead of project root; changed to `.parent.parent.parent`
- Fixed `GET /pines/{path}/js` 404 error — Starlette `{path:path}` greedily consumed `/js` suffix; restructured to `GET /pines/js/{path}` to avoid ambiguity
- Fixed pine selector sending full workspace path (`scripts/pines/pine/...`) instead of pine-dir-relative path (`ArpaBox_Indicator.pine`) to `/js` endpoint
- Fixed duplicate timestamp crash in `chart-manager.ts` `addTradeLine` — trades with equal entry/exit time caused lightweight-charts assertion error

### Added
- Subindicators and substrategies support in Pines page — backend `rglob` scans all subdirectories, frontend groups by subfolder with section headers
- Subfolder-aware routes: `/pines/:subfolder/:filename` for nested pine files
- `subfolder` field in `PineFileInfo` model (backend + frontend)
- Copy source code button in pine detail code viewer — `content_copy` icon, top-right, shows `check` for 2s after copy
- Pine Scripts management page in `cockpit/frontend/src/app/pages/pines/` — list all `.pine` files with metadata, variant detection (`.py`, `.ts`, `.mq5`), and input/group counts
- Pine detail page in `cockpit/frontend/src/app/pages/pines/detail/` — code viewer with edit mode that auto-generates forms from parsed `input.*()` declarations
- `GET /api/pines` backend endpoint in `cockpit/backend/api/pines.py` — lists `.pine` files with parsed metadata and transpiled variant detection
- `GET /api/pines/:filename` backend endpoint — returns full source code + parsed inputs via `pine_lib` AST parser
- `PUT /api/pines/:filename/inputs` backend endpoint — updates input default values directly in `.pine` source files
- Pine data models in `cockpit/frontend/src/app/pages/pines/models/pine.models.ts`
- `getPines()`, `getPine()`, `updatePineInputs()` methods in `api.service.ts`
- "Pines" nav item in sidebar with `forest` icon
- Routes: `/pines` (list) and `/pines/:filename` (detail/editor)
- Backtest Configuration page in `cockpit/frontend/src/app/pages/backtest/` — full form with Data Source, Symbols, Scripts, Data Range, Trading Parameters, and Summary sections
- `backtest.component.html` + `backtest.component.scss` — responsive Material Design form pre-filled from `arpabox.toml` defaults
- `GET /api/backtest/config` backend endpoint in `cockpit/backend/api/backtest.py` — returns form defaults, available sources, symbols per source, scripts, timeframes, sessions, range capabilities
- `POST /api/backtest/run` backend endpoint — executes backtest subprocess (eToro, Yahoo, MT5) with full parameter passthrough, 600s timeout
- `getBacktestConfig()` and `runBacktest()` methods in `api.service.ts` with `BacktestConfigResponse`, `BacktestRunRequest`, `BacktestRunResponse` interfaces
- Configuration page full implementation in `cockpit/frontend/src/app/pages/config/` — Form mode and Raw TOML editor with save/discard
- `ConfigFormComponent` — structured form with sections: General, Backtest Defaults, MetaTrader 5, Pine Tools, Paths
- `ConfigRawEditorComponent` — textarea-based TOML editor with syntax-aware styling
- `EnvCheckComponent` — environment verification (Python, packages, credentials, MT5)
- Config models and constants in `config.models.ts` — `ArpaboxConfig` interface, `CONFIG_OPTIONS`, `DEFAULT_CONFIG`
- `GET /api/config/env-check` backend endpoint — verifies Python version, packages, credentials
- Backup on save in `config.py` — creates timestamped copy in `.config-backups/` before overwriting
- `getEnvCheck()` and `EnvCheckResult` / `EnvCheckItem` interfaces in `api.service.ts`
- Rename backtest runs: edit icon on log cards + inline rename input in `logs.component.ts`
- `PATCH /api/logs/backtests/{platform}/{run_id}/rename` endpoint in `logs.py`
- `renameBacktest()` method in `api.service.ts`
- Accounts management backend API in `cockpit/backend/api/accounts.py` — CRUD + test connectivity for platform accounts (eToro, MT5, TradingView)
- Account configuration dialog component in `cockpit/frontend/src/app/pages/accounts/account-dialog/` — per-platform credential forms with save, delete, and test actions
- Account models and platform definitions in `cockpit/frontend/src/app/pages/accounts/models/account.models.ts`
- API service methods for accounts in `cockpit/frontend/src/app/core/api.service.ts` — getAccounts, saveAccount, deleteAccount, testAccount
- `[accounts]` section in `arpabox.toml` for eToro, MT5, and TradingView account configs
- `tomli_w` dependency in `cockpit/backend/pyproject.toml` for TOML writing

### Changed
- Fixed `getConfigRaw()` and `saveConfigRaw()` in `api.service.ts` — now correctly handles JSON `{content}` response/request format
- Rewrote accounts page component — dynamic cards from backend API, status indicators, connect/edit actions via Material dialog
- Dual view mode in Trade Viewer: "all trades" overview vs single-trade zoom
- `setAllTradeMarkers()` in `chart-manager.ts` — renders entry/exit markers for all symbol trades simultaneously
- "All trades" option in trade dropdown — shows every entry/exit marker on chart at once
- White dashed entry→exit line for each trade in `chart-manager.ts` via `addTradeLine()`
- `viewMode` signal (`'all'` | `'single'`) in `trade-viewer.component.ts`
- `onTradeDropdown()` method handling mode switch between all/single
- Reset scale button (`fit_screen` icon) in Trade Viewer toolbar — resets time scale and price auto-scale
- Lock chart toggle (`lock`/`lock_open` icon) in Trade Viewer toolbar — disables scroll and zoom
- `_toNum` helper in `pine2ts/runtime.ts` — safe nullish-to-number coercion for for-loop bounds
- `position_size` snake_case getter alias on `Strategy` class in `pine2ts/runtime.ts`

### Changed
- Symbol dropdown only shows symbols with trades (no 0-trade entries)
- Symbol selection now enters "all trades" mode by default, showing all markers + fitContent
- Trade selection switches to "single" mode with zoom focus
- Trade info overlay only shows in single-trade mode
- Entry markers no longer show text — clean arrows only
- Exit markers no longer show text — clean arrows only
- Entry arrow color: blue (`#3b82f6`) for buy, red (`#ef4444`) for short
- Trade arrow markers now anchored to actual entry/exit price levels (via line series markers), not candle OHLC
- Loading overlay now uses full-size black background with 50% opacity instead of floating text

### Fixed
- Fixed NG8011 content projection warning in `pine-detail.component.html` — wrapped `@if`/`@else` block contents in `<ng-container>` so `mat-icon` projects into MatButton icon slot
- Fixed Cockpit launcher in `wizard/cockpit.py` — rewritten with `_spawn_in_terminal()` using `cmd /k` + `CREATE_NEW_CONSOLE`; each server gets its own titled window ("ArpaBox Frontend" / "ArpaBox Backend"), window stays open on crash for error visibility, closing the window kills the server
- Fixed SL price lines accumulating across trade switches — `clearPriceLines()` now tracks and removes all created price lines
- Fixed per-call-site state collision in `pine2ts/runtime.ts` — `taEma`, `taRma`, `taAtr`, `taMacd`, `taObv`, `taCum`, `taSupertrend`, `taBarssince` now use counter-based state keys
- Fixed `taSupertrend` band logic in `pine2ts/runtime.ts` — corrected `finalLower`/`finalUpper` clamping to match Pine Script standard
- Fixed for-loop with explicit step in `pine2ts/codegen_ts.py` — auto-detects direction (`_step > 0`) instead of hardcoded `<=`
- Fixed for-loop null bounds in `pine2ts/codegen_ts.py` — uses `_toNum()` coercion to prevent TS strict null errors
- Fixed arithmetic ops in `pine2ts/runtime.ts` — `_add`, `_sub`, `_mul`, `_div`, `_mod`, `_neg`, `_cmp` now accept `Series<PineFloat>` and unwrap
- Fixed `pineMath` functions in `pine2ts/runtime.ts` — all accept `unknown` and unwrap Series (abs, max, min, round, floor, ceil, sqrt, pow, log, log10, sign, avg, sum, trig functions)
- Fixed `seriesGet` in `pine2ts/runtime.ts` — accepts nullable index (`unknown` → coerces to 0)
- Fixed `timeFunc` in `pine2ts/runtime.ts` — accepts timezone 3rd parameter
- Fixed Strategy `entry()`/`exit()` in `pine2ts/runtime.ts` — changed from opts-object to variadic positional params matching Pine codegen output
- Fixed `lineNew` param order in `pine2ts/runtime.ts` — reordered to `color, style, width, extend, xloc` matching Pine Script convention
- Fixed drawing methods (`boxNew`, `boxSetRight`, `lineNew`, `lineSetXy2`) in `pine2ts/runtime.ts` — accept `unknown` params and unwrap Series
- Fixed `plotshape` in `pine2ts/runtime.ts` — added missing `size` 8th parameter
- Fixed `pine2ts/codegen_ts.py` variable declarations — all `let` decls typed as `any` to prevent reassignment type narrowing errors
- Fixed `pine2ts/codegen_ts.py` function param types — `int`/`float` now map to `PineFloat` instead of `number | null`
- Fixed 11 stateful `ta.*` functions in `pine2ts/codegen_ts.py` — routed through `rt.*` instance methods instead of static `ta.*`
- Added `bar_index` alias in generated function definitions in `pine2ts/codegen_ts.py`
- Removed dead `strTostring.tostring` mapping in `pine2ts/codegen_ts.py`

### Changed
- Trade Viewer auto-selects first trade of newly selected symbol on symbol change

### Added
- Full Strategy module in `pine2ts/runtime.ts` — position simulator with entry/exit, pending orders, SL stops, MAE/MFE tracking, equity curve, and closed trade records (parity with pine2py)
- 25+ new `ta.*` indicators in `pine2ts/runtime.ts`: `rma`, `wma`, `vwma`, `stdev`, `variance`, `tr`, `cci`, `mfi`, `obv`, `cum`, `macd`, `bb`, `linreg`, `percentrank`, `correlation`, `swma`, `hma`, `supertrend`, `highestbars`, `lowestbars`, `valuewhen`, `barssince`, `rising`, `falling`
- Stateful EMA/ATR/change in `pine2ts/runtime.ts` using Wilder's RMA (matching pine2py behavior)
- `str` module in `pine2ts/runtime.ts` — `contains`, `length`, `replace_all`, `lower`, `upper`, `startswith`, `endswith`, `substring`
- `format` module in `pine2ts/runtime.ts` — `mintick`, `percent`, `volume` constants
- `timeframe` module in `pine2ts/runtime.ts` — `period`, `multiplier`, `isintraday`, `isdaily`, etc.
- `PineResult` interface in `pine2ts/runtime.ts` — structured return from `run()` with trades, equity curve, strategy state
- `line`/`label` style constants (`line.style_solid`, `label.style_label_up`, etc.)
- Extended `array` module — `first`, `clear`, `includes`, `indexof`, `sort`, `copy`, `reverse`, `concat`, `pop`, `shift`, `unshift`, `insert`, `fill`, `min`, `max`, `sum`, `avg`
- Extended `pineMath` — `pi`, `e`, `phi`, `rphi`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `exp`, `todegrees`, `toradians`, `random`, `avg`, `sum`
- Full box/line/label getter/setter methods — `boxSetLeft`, `boxGetLeft`, `lineSetWidth`, `lineSetExtend`, `labelSetText`, `labelSetXy`, etc.
- `bgcolor`, `fill`, `plotchar`, `plotarrow` stubs in `PineRuntime`

### Changed
- `pine2ts/runtime.ts` `run()` now returns `PineResult` (was `void`), includes strategy processing per bar
- `pine2ts/codegen_ts.py` imports updated — now exports `str`, `format`, `timeframe`, `Strategy`, `line as lineStyle`, `label as labelStyle`
- `pine2ts/codegen_ts.py` `_translate_func` expanded from ~30 to ~150 mappings (all ta/strategy/drawing/array/str/math functions)
- `pine2ts/codegen_ts.py` `_translate_dot_access` handles `line`/`label` style constants vs methods separately

### Added
- New `pine2ts` tool — Pine Script v5 to TypeScript converter for Angular/web frontends
- TypeScript runtime (`pine2ts/runtime.ts`) with `PineRuntime`, `Series`, `ta`, `color`, `pineMath`, safe arithmetic, and drawing object support
- CLI: `python -m pine2ts convert <file.pine>` and `python -m pine2ts runtime` to export the runtime file
- Registered `pine2ts` in backend `TOOL_REGISTRY` (API endpoint `/api/tools/run`)
- Added `Pine → TypeScript` card in cockpit frontend Tools page
- Created `PINE2TS_UX.md` wizard UX documentation with pipeline, chain flows, and Angular integration guide
- Added `pine2ts` to wizard tool chain flow (offered after pine2py conversion)
- Added `pine2ts` to wizard Pine Tools submenu in `tools_menu.py`
- Added `Deploy to MT5` tool to cockpit backend and frontend — copies indicators/EAs to MetaTrader 5 terminal (reads `mt5.terminal_path` and `deploy.*` from `arpabox.toml`)
- Added `pines2pine` multi-file merge UI: `GET /api/tools/pine-merge-files` endpoint returns sources (subdirectory .pine) and outputs (top-level .pine); frontend shows checkbox multi-select for sources and single select for output file, matching wizard behavior

### Changed
- `pine2mq5` now supports `subfolder` param (`indicators`/`experts`) in backend API and frontend UI, matching wizard behavior
- Fixed cockpit tool output paths to match wizard conventions (`pines/py/`, `pines/ts/`, `pines/mq5/indicators/`) instead of outputting next to source file
- Made caveman mode always active by default in `caveman.instructions.md` — no longer requires user activation phrases

### Fixed
- Fixed `clean_caches` targets: removed `tradingview` from backend/frontend to match wizard and actual script (only `etoro`, `metatrader5`, `All`)
- Read version from package metadata in `cockpit/backend/api/health.py` instead of hardcoded string

### Added
- Export button (`file_download` Material Icon) in Trade Viewer objects panel header — downloads trade + drawings as JSON (matching `charts.html` `tvExportData()`)
- TODO entry for future symbol selector redesign (action-based grouping with trade count and P&L)

### Fixed
- Fixed Trade Viewer JSON export to include `candles` and `pine` artifacts matching `charts.html` `tvExportData()` output format
- Fixed Trade Viewer export filename to use trade label (e.g. `ArpaBox__1_B_EURUSD_-1666_67.json`) matching legacy format

### Changed
- Metric tool rendering: shaded fill opacity increased to 0.18, added `strokeRect` border, horizontal midline now at visual center `(y1+y2)/2` with solid color (was dashed at y1 level), label positioned OUTSIDE rectangle (above if fits, below otherwise) matching `charts.html`
- Metric tool label now shows absolute diff with sign prefix and comma-separated bars/duration (matching `charts.html` format)

### Fixed
- Fixed cursor hover feedback for ALL drawing types — now uses raw pixel coordinates from `pointermove` event directly instead of time/price round-trip (which lost sub-candle precision and missed trendlines)
- Fixed non-selected drawing hover: shows `pointer` cursor when hovering any visible drawing, `grab`/`crosshair`/`resize` only for selected drawing's handles (matching `charts.html` behavior)

### Changed
- Rewritten `drawing-manager.ts` with 8-handle system (p1/p2/c3/c4/mt1/mt2/mp1/mp2) matching `charts.html` for box-like drawings
- Metric tool rendering now shows shaded rect, horizontal midline (dashed), diagonal arrow with arrowhead, rounded label box with dark background, price/% statistics, bar count + adaptive duration string
- ManualOp rendering now shows shaded zone, dashed diagonal entry→exit, arrowhead at exit, entry dot with "E" label, direction label (▲ LONG / ▼ SHORT)
- Box rendering now shows 8 handles (4 corners + 4 edge midpoints) when selected
- Trendline rendering now shows endpoint dots and white highlight when selected
- Replaced all emoji icons with Material Icons in toolbar (`undo`, `redo`, `grid_on`, `photo_camera`, `delete`) and objects panel (`visibility`, `visibility_off`, `close`)
- Updated `DRAWING_TOOL_ICONS` from emoji characters to Material Icon names (`horizontal_rule`, `check_box_outline_blank`, `show_chart`, `straighten`, `arrow_upward`, `arrow_downward`)
- Changed Equity Curve line color from blue (`#3b82f6`) to white (`#ffffff`) to match `charts.html`

### Fixed
- Fixed drawing redraw on chart pan/zoom via `subscribeVisibleLogicalRangeChange` subscription in `drawing-manager.ts`
- Fixed continuous redraw during pointer interaction via `startInteracting()`/`stopInteracting()` RAF loop
- Fixed time coordinate extrapolation beyond data range using computed bar interval
- Fixed cursor feedback when hovering drawings — shows `grab`/`crosshair`/`ew-resize`/`ns-resize` per handle type
- Fixed body drag using logical coordinate delta from origin for precise translation
- Fixed drag for all 8 handle types: corners move both axes, edge midpoints move single axis
- Fixed Trade Viewer drawing tools: moved interaction events from canvas (which had broken `pointer-events: none`) to chart-wrapper container, matching `charts.html` approach
- Fixed Trade Viewer keyboard controls: added `target.tagName` guard for INPUT/SELECT/TEXTAREA, fixed Ctrl+Shift+Z redo key case (uppercase Z), fixed Escape key order (deselect before cancel tool)
- Fixed Trade Viewer magnet activation: now uses keydown/keyup for Control key matching `charts.html`, instead of broken onCanvasMouseMove
- Fixed Trade Viewer drawing canvas DPR: added `devicePixelRatio` scaling to `resizeCanvas()` and all rendering — fixes blurry drawings on HiDPI displays
- Fixed Trade Viewer volume series: now conditionally created only if data has non-zero volume — removes phantom 0-value line on Etoro data
- Fixed Trade Viewer drawing drag: now disables chart scroll/scale during drag and re-enables on release, matching `charts.html`
- Fixed Trade Viewer click-after-drag: added `dragJustEnded` guard to suppress accidental click after drag end
- Fixed Trade Viewer two-point drawing: disables chart scroll/scale while placing second point, re-enables on completion
- Fixed Trade Viewer crosshair cursor: added `.tool-active` class on chart-wrapper for crosshair cursor when drawing tool is active
- Fixed Trade Viewer candlestick colors: changed from green/red to B&W style (`upColor: #ffffff`, `downColor: #000000`, white borders/wicks) matching `charts.html`
- Fixed Trade Viewer chart background from `#000000` to `#0a0a0a`, grid from `rgba(255,255,255,0.04)` to `#1a1a1a`, text from `#cccccc` to `#999999`
- Fixed Trade Viewer border colors from `rgba(255,255,255,0.1)` to `#333333` on time scale and right price scale
- Fixed Trade Viewer crosshair: removed extra line colors, matching `charts.html` minimal crosshair config
- Fixed Trade Viewer markers: now shows only current trade (blue entry, P&L-colored exit arrow) instead of all trades for the symbol
- Fixed Trade Viewer exit marker shape: uses opposite-direction arrow instead of `circle`, matching `charts.html`
- Fixed Trade Viewer price lines: removed extra entry price line, kept only SL (red dashed) and SL final (orange `#ff8800` dashed)
- Fixed Trade Viewer zoom: uses margin 40 bars before, tailMargin max(15, margin/3) after, with `requestAnimationFrame` + `setTimeout` retry
- Fixed Trade Viewer OHLC legend: dynamic precision (2 decimals for prices >100, 5 otherwise), removed change/changePct display, added time display
- Fixed Trade Viewer trade info: dynamic precision, labels with colons matching `charts.html` format
- Fixed Trade Viewer intraday detection: `timeVisible` now conditional on whether candles are intraday (multiple candles per day)
- Fixed Trade Viewer `autoSize: true` enabled, `minBarSpacing: 1` added, removed unnecessary `scaleMargins` on right price scale
- Fixed Trade Viewer volume bar opacity from `0.3` to `0.35` matching `charts.html`

### Added
- Added full Dashboard page with KPI cards (runs, trades, win rate, P&L, wins, losses), platform overview, best/worst run highlights, P&L sparkline chart, and recent backtests table
- Added `KpiCardsComponent` — 6 KPI stat cards with color-coded icons
- Added `PnlSparklineComponent` — cumulative P&L line + per-run bar chart using Chart.js
- Added `RecentRunsComponent` — tabular list of recent runs with report/trade viewer links
- Added `PlatformOverviewComponent` — per-platform stats cards + best/worst run highlights
- Added `DashboardSummary` models (`dashboard.models.ts`)
- Added backend `GET /api/dashboard/summary` endpoint aggregating KPIs from all backtest runs
- Added Trade Viewer navigation link to logs listing cards and report page header

### Fixed
- Fixed Gantt timeline width overflow: added `:host { display: block; min-width: 0; overflow: hidden }`, `overflow: hidden` + `min-width: 0` on `.gantt-card`, `overflow-x: hidden` + `width: 100%` on `.gantt-scroll`, and `width: 100% !important` on canvas to prevent expansion beyond parent container
- Rewrote `GanttTimelineComponent` — no longer uses `ChartCardComponent`; renders its own canvas with explicit height, scrollable container (`max-height: 500px`), and computed x-axis `min`/`max` bounds with 5% padding
- Fixed Gantt chart invisible bars: canvas had no explicit height (defaulted to 150px for 72 trades → ~2px bars). Now uses `trades.length * 36 + 60`
- Fixed Gantt unit toggle: added "Auto" (no unit lock) and "Weeks" options; "Auto" is now the default
- Fixed zero-duration trades invisible in Gantt: bars with identical entry/exit now get 1-minute minimum width
- Fixed `ChartCardComponent` reactivity: uses `afterRenderEffect` to react to config signal changes
- Fixed tool error handler in `tools.component.ts` — now shows actual backend error detail instead of generic "Failed to reach backend" for all failures
- Fixed hardcoded "Backend: Connected" footer in `app.ts` / `app.html` — now polls `/api/health` every 10s and reflects real connectivity status

### Added
- Added Trade Viewer page at `/logs/:platform/:runId/tradeviewer` with lightweight-charts v4 candlestick chart
- Added `ChartManager` service — manages lightweight-charts instance, candlestick + volume series, Pine overlay primitives, trade markers, price lines, OHLC crosshair legend
- Added `DrawingManager` — 6 drawing tools (hline, box, trendline, metric, long_op, short_op) with undo/redo stacks, hit testing, drag editing, magnet snap to OHLC
- Added Pine overlay primitives: `PineBoxPrimitive`, `PineLinePrimitive`, `PineLabelPrimitive` using ISeriesPrimitive API
- Added `TvToolbarComponent` — drawing tool selector, undo/redo, magnet, screenshot, clear
- Added `TvObjectsPanelComponent` — lists drawings with visibility toggle and delete
- Added Trade Viewer models in `trade-viewer.models.ts` — ChartCandle, VolumeBar, PineArtifacts, DrawingObject, MagnetSnap, etc.
- Added keyboard shortcuts: 1-6 for tools, Ctrl+Z/Ctrl+Shift+Z undo/redo, Delete, Escape, arrow keys for trade navigation
- Added backend `GET /api/logs/backtests/{platform}/{run_id}/tradeviewer/{symbol}` endpoint returning candles + Pine artifacts/settings
- Added backend `GET /api/logs/backtests/{platform}/{run_id}/symbols` endpoint listing symbol folders
- Added `getTradeViewerData()` and `getBacktestSymbols()` methods to frontend `ApiService`
- Installed `lightweight-charts@4` npm package
- Added backtest report page at `/logs/:platform/:runId/report` with lazy-loaded route
- Added 12 report section components: stats overview, equity curve, P&L per trade, symbol P&L, win/loss doughnut, symbol win/loss stacked bar, trade duration, R-multiple, MAE & MFE bars, MAE vs MFE scatter, Gantt timeline with time unit toggle, sortable trade log table
- Added shared `ChartCardComponent` — generic Chart.js canvas wrapper with SSR-safe `afterNextRender()`
- Added shared `StatCardComponent` — reusable stat card with tooltip and color class
- Added `PnlColorPipe` — returns 'positive'|'negative'|'neutral' CSS class from numeric value
- Added `backtest-charts.util.ts` — 12 builder functions that transform raw trade data into Chart.js configurations
- Added `backtest.models.ts` — TypeScript interfaces for all backtest data structures (summary, metrics, trades, stat cards, Gantt bars)
- Added backend `GET /api/logs/backtests/{platform}/{run_id}/trades` endpoint returning parsed `trades.jsonl`
- Added `getBacktestTrades()` method to frontend `ApiService`
- Installed `chart.js`, `chartjs-adapter-date-fns`, and `date-fns` npm packages

### Changed
- Updated `LogsComponent` — now fetches and displays backtest runs as cards with summary stats and "View Report" navigation links
- Updated `BacktestRun` interface in `ApiService` to match actual backend response shape
- Updated `getBacktestSummary()` return type from `Record<string,unknown>` to `Observable<BacktestSummary>`

### Changed
- Switched frontend theme to high-contrast dark mode matching `charts.html` — pure black (#000000) background, #0a0a0a surfaces, #ffffff text, #333333 borders
- Updated CSS custom properties in `styles.scss` — added `--ab-surface-alt`, `--ab-border-strong`, `--ab-text-muted`, `--ab-profit-bg`, `--ab-loss-bg`, `--ab-radius`, `--ab-radius-sm`
- Updated sidebar background to `#0f0f0f` and nav item colors for higher contrast in `app.scss`

### Added
- Added `cockpit` option in Wizard main menu — launch frontend, backend, or both from `arpabox` CLI
- New `wizard/cockpit.py` module with submenu: Frontend + Backend, Frontend only, Backend only
- Added shared utility styles in `styles.scss` — `.stats-grid`, `.stat-card`, `.ab-card`, `.ab-grid`, `.badge-long`/`.badge-short`, `.ab-table`, `.ab-console`, `.tip` tooltip matching charts.html patterns
- Added Angular Material overrides in `styles.scss` — high-contrast colors for `mat-card`, `mat-form-field`, `mat-toolbar`, `mat-select-panel`, `mat-progress-bar`

### Changed
- Simplified `README.md` — rewritten as a workspace guide with structure, four interfaces table, setup, and usage sections; removed strategy details and verbose platform instructions

### Added
- Added `cockpit/docs/WORKFLOW.md` — full architecture doc explaining old (wizard CLI) vs new (Cockpit) workflow, data flow diagrams, endpoint table, security model, project structure
- Added `api/tools.py` — backend tool execution API with whitelisted commands, pine file listing, and subprocess runner
- Added tools endpoints to `ApiService` — `getTools()`, `getPineFiles()`, `runTool()`
- Added Angular 21 frontend skeleton in `cockpit/frontend/` — scaffolded with Angular CLI 21.2.7, Angular Material 21.2.6, SCSS, routing, dark theme
- Added layout shell in `app.ts`/`app.html`/`app.scss` — topbar, collapsible sidebar with 7 nav items, router-outlet content area, status bar
- Added global dark theme in `styles.scss` — GitHub Dark base (#0d1117), CSS custom properties (`--ab-*`), Inter + JetBrains Mono fonts
- Added 7 page components: Dashboard, Operate (Coming Soon), Backtest, Logs, Tools, Config, Accounts — all lazy-loaded via `loadComponent`
- Added `app.routes.ts` with lazy-loaded routes for all 7 pages + wildcard redirect
- Added `core/api.service.ts` — HttpClient wrapper for health, config, and logs API endpoints
- Added `proxy.conf.json` — forwards `/api` to FastAPI backend at `localhost:8000`
- Added FastAPI backend skeleton in `cockpit/backend/` — `main.py` app factory, CORS, 3 API routers (health, config, logs), arpabox.toml config loader
- Added `api/health.py` — `GET /api/health` endpoint
- Added `api/config.py` — `GET /api/config`, `GET /api/config/raw`, `PUT /api/config/raw` with TOML validation
- Added `api/logs.py` — backtest log browsing endpoints with summary and report

### Fixed
- Fixed `changeDetection: 0` in `app.ts` — replaced numeric literal with `ChangeDetectionStrategy.OnPush` enum member
- Fixed icon font in `index.html` — switched from Material Symbols Outlined to Material Icons (mat-icon default font family)
- Fixed tool execution crash on Windows — replaced `asyncio.create_subprocess_exec` with `subprocess.run` in thread executor (`NotImplementedError` on default Windows event loop)

### Changed
- Rebuilt `ToolsComponent` — interactive cards with hover/click, detail view with file/target selectors, console output area, progress bar, and Run button calling backend API
- Copied wizard UX docs from `documentation/interfaces/wizard/` to `cockpit/docs/wizard/` for co-location with cockpit docs
- Rewrote `cockpit/docs/UI_PLAN.md` — simplified from ambitious 14-module trading desk to practical v1 that mirrors the CLI wizard with 7 sections (Dashboard, Operate [Coming Soon], Backtest, Logs, Tools, Config, Accounts)

### Added
- Added `.github/instructions/angular.instructions.md` — Angular 21 conventions, patterns, and deprecated-API guard for Cockpit frontend development
- Added `cockpit/` — ArpaBox Cockpit project: unified web dashboard for managing the entire trading system
- Added `cockpit/docs/ARCHITECTURE.md` — system architecture (FastAPI backend + Angular 19 frontend), data flow, security model
- Added `cockpit/docs/REQUIREMENTS.md` — 14 feature modules with 130+ requirements (Dashboard, Platform Control, Chart, Signals, Orders, Positions, Logs, Config, Backtest, Analysis, Risk, Pine, LLM, Notifications)
- Added `cockpit/docs/UI_PLAN.md` — UI/UX wireframes for all pages, color palette, typography, responsive strategy
- Added `cockpit/docs/TECH_STACK.md` — tech choices with rationale (FastAPI, Angular 19, Lightweight Charts, NgRx Signal Store, Monaco Editor) and 6 ADRs
- Added `cockpit/docs/ROADMAP.md` — 4-phase development plan with 80+ tasks, dependency graph, and prerequisites

### Removed
- Removed empty `aa/` placeholder folder (renamed to `cockpit/`)

### Added
- Added `TRADEVIEWER_BOX_DIAGNOSIS.md` — detailed diagnosis of box rendering pipeline, two bugs identified, full data flow documented

### Fixed
- Fixed `color.new()` in `pine2py/runtime.py` producing invalid 11-char hex strings when called on colors that already have an alpha channel — now strips existing alpha before appending new one
- Fixed descending `for` loops in `pine2py/codegen.py` generating empty `range()` — Pine `for j = N to 0` now correctly emits a descending range, fixing box dimension initialization from intermediate bars
- Fixed `_collect_constants` in `pine_lib/settings.py` using last-write-wins for reassigned variables — `GRP_BOX` no longer collapses all input groups under `"▸ Moving Average"`, settings overrides now match runtime keys
- Fixed `_hex_with_alpha` in `pine_lib/settings.py` not stripping existing alpha before appending — prevents future double-alpha issues in settings extraction
- Regenerated `ArpaBox_Indicator.py`, `ArpaBox_Strategy.py`, `BoxEngine_TEST.py` with fixed transpiler
- Fixed Trade Viewer not rendering boxes — removed overly aggressive filter in `backtest/runner.py` that discarded boxes spanning >50% of the dataset, causing all BoxEngine boxes to be stripped from `pine_artifacts.json`
- Added entry signal detection in `BoxEngine.pine` — square icons at potential entries after box confirmation (retrace to confirmLvl then break back in trend direction), with toggle and color inputs
- Split `ArpaBox_Strategy.pine` into 6 substrategy modules in `substrategies/`: `BoxEngine`, `Filters`, `Signals`, `Execution`, `RiskManagement`, `Visual`
- Added `manifest_strategy.json` for pines2pine merger — strategy counterpart of the indicator manifest
- Shared strategy defaults in `core/arpabox/defaults/parameters.json` — single source of truth for strategy, sessions, agent, backtest config
- `setup_backtest_llm()` helper in `arpabox.llm_bridge` — eliminates duplicated LLM setup block across platforms
- `point_value` documentation note in `etoro/config/instruments.json`

### Fixed
- Fixed Trade Viewer not rendering boxes — removed overly aggressive filter in `backtest/runner.py` that discarded boxes spanning >50% of the dataset, causing all BoxEngine boxes to be stripped from `pine_artifacts.json`
- Fixed eToro `OrderManager` and `PositionManager` missing `env` parameter — all client trade calls now pass environment correctly (C1)
- Fixed `_send_limit_order` passing `units` kwarg where client expects `amount` (C1)
- Fixed `_cancel_order` passing `instrument_id` where `env` expected (C1)
- Fixed `_close` passing `instrument_id` where `env` expected (C1)
- Fixed `instruments.json` NSDQ100/OIL ID collision — both had `instrument_id: 28`, NSDQ100 set to null pending API verification (C2)
- Translated Spanish comments/strings to English in `runner.py`, `backtester.py`, `instruments.json`

### Changed
- `load_params_and_instruments()` now loads core defaults first, then merges platform overrides — returns 6-tuple with extras dict (M1, M7)
- `load_platform_config()` forwards the 6-tuple including raw extras for platform-specific keys like `mt5` (M2)
- TradingView `config.py` now loads from own platform root via core defaults — removed hard-coded eToro dependency (M1)
- MT5 `config.py` reads `mt5` block from loader extras instead of re-reading `parameters.json` (M2)
- Renamed `_run_pine_strategy` → `run_pine_strategy` and `_ensure_pine_imports` → `ensure_pine_imports` in `backtest/runner.py` (M3)
- eToro `_parse_candles` now delegates to core `parse_candles()` after unwrapping nested format (M5)
- MT5 `_parse_candles` replaced with core `parse_candles()` (M5)
- Both `run_backtest()` functions now use `setup_backtest_llm()` from core (M6)
- Simplified `etoro/config/parameters.json` and `metatrader5/config/parameters.json` to platform-specific overrides only (M7)
- Moved `import asyncio, math` from retry loop body to top-level in `etoro_client.py` (L3)

### Removed
- Removed dead imports (`Candle`, `parse_candles`, `save_candles`, `load_candles`) from both `data_downloader.py` files (L1)
- Removed dead `OpenPosition` import from both `main.py` files (L2)
- Removed duplicated strategy/sessions/agent/backtest params from platform `parameters.json` files (M7)

### Added
- Added `english-only.instructions.md` — enforces English in all output and auto-translates Spanish content
- Added `scripts/platforms/TODO.md` — post-refactoring audit with 3 critical bugs, 7 medium issues, 4 low-priority cleanups
- Added `PLATFORM.md` documentation for eToro, MetaTrader 5, and TradingView platforms — explains what's platform-specific vs shared core, CLI commands, config, architecture, and dependencies
- Added `scripts/platforms/TODO.md` — refactoring plan for platform deduplication and restructuring
- Extracted shared candle parser to `core/arpabox/backtest/candle_parser.py` — `parse_candles`, `save_candles`, `load_candles` now shared by eToro and MT5
- Extracted shared CLI builder to `core/arpabox/cli.py` — `build_platform_parser`, `parse_args`, `apply_config_overrides`, `run_agent_main`
- Extracted shared config loader to `core/arpabox/config_loader.py` — `load_platform_config`, `AppConfigBase`
- Moved Yahoo Finance data layer to `core/arpabox/data/yahoo.py` — `fetch_candles`, `resolve_ticker`, `SYMBOL_MAP`, `POINT_VALUES` now reusable by any platform
- Added `scripts/platforms/yahoo/README.md` — documents Yahoo data source location in core

### Changed
- Refactored eToro and MT5 `tools/main.py` to use shared CLI builder from core — reduced ~100 duplicated lines per platform
- Refactored eToro and MT5 `tools/config.py` to use shared `load_platform_config()` from core
- Refactored eToro and MT5 `backtest/data_downloader.py` to import candle parsing from core instead of local duplicates
- Replaced `tradingview/tools/data.py` with re-exports from `arpabox.data.yahoo`
- Replaced `tradingview/tools/config.py` inline Yahoo mappings with imports from `arpabox.data.yahoo`
- Replaced `tradingview/tools/llm_analyst.py` wrapper with direct `arpabox.llm_analyst.LLMAnalyst` usage in `main.py`

### Removed
- Deleted `tradingview/tools/llm_analyst.py` — redundant thin wrapper over `arpabox.llm_analyst`

### Changed
- Removed all ArpaBox-specific defaults from tools: generic indicator names in `pines2pine/merger.py`, generic header/copyright in `pine2mq5/codegen_mq5.py`, generic docstrings in `pine2py/pine_engine.py` and `pine_lib/lexer.py`

### Added
- New `tools-standalone.instructions.md` — enforces tool independence from ArpaBox
- New `scripts/tools/README.md` — documents standalone and ArpaBox usage for all 3 tools

### Fixed
- Fixed BoxEngine border colors hardcoded (purple/blue/gray) ignoring user color inputs — now derived from fill color via `color.new(fillColor, 20)` in both `BoxEngine.pine` and `ArpaBox_Indicator.pine`

### Changed
- Replaced single `BX_BROKEN_COLOR` input with directional `BX_BREAK_UP_COLOR` (teal) and `BX_BREAK_DN_COLOR` (red) in `BoxEngine.pine` and `ArpaBox_Indicator.pine`
- Updated default `BX_CONFIRM_COLOR` from faint white to semi-transparent blue `#2962FF` matching Pine conventions
- Applied same BoxEngine fixes to both `subindicators/BoxEngine.pine` (standalone) and `ArpaBox_Indicator.pine` (merged)

### Fixed
- Fixed log output path in eToro, MetaTrader5, and TradingView backtest CLIs — resolved to `scripts/logs/` instead of workspace root `logs/`

### Fixed
- Added `plot(na, display=display.none)` to `BoxEngine.pine` and `StructureEngine.pine` — Pine Script v5 requires at least one output function call; `box.new()`/`line.new()` only qualify in v6+

### Added
- New `pine_lib.strip` module — strips comments, blank lines, and trailing whitespace from Pine Script files (CLI + API). Reduces `ArpaBox_Indicator.pine` from ~83K to ~39K chars (53% reduction)

### Fixed
- Added `last_bar_index` property to `pine2py` runtime, codegen, and `PineEngine` — fixes `name 'last_bar_index' is not defined` error during backtest that caused Box Engine bar-limit guard to crash and suppress all indicator output

### Changed
- Translated all Spanish comments, input labels, tooltips, and documentation blocks to English in `StructureEngine.pine`
- Changed `i_bxRetrace` options from `"Último"/"Más profundo"` to `"Latest"/"Deepest"` in `StructureEngine.pine`
- Unified confirm lines in `BoxEngine.pine`: single yellow color, solid style, width=1 for both confirm ratio line and vertical confirm line (removed separate white dashed vertical line)

### Added
- Enable/disable toggles (`i_bx50hEnabled`, `i_bx50vEnabled`) for 50% horizontal and vertical center lines in `BoxEngine.pine`, active across all box states (Building, Confirmed, Broken)
- Enable/disable input toggle (`maEnabled`) in `MovingAverage.pine` SubIndicator
- Tooltips for all inputs in `MovingAverage.pine`

### Changed
- Translated Spanish strings to English in `scripts/tools/clean_caches.py` and `scripts/tools/clean_logs.py`

### Added
- `// @pines2pine` directive parsing in `.pine` files: `prefix=`, `rename OLD=NEW`, `shared SYM1 SYM2`
- `_tail.pine` convention: `_*.pine` files in SubIndicator dirs are auto-appended after merge
- Output metadata extraction: re-merge reads `indicator_name`, `shorttitle`, `max_*_count` from existing output `.pine`

### Changed
- Default `indicator_name`/`shorttitle` now derived from output `.pine` filename (e.g. `ArpaBox_Indicator.pine` → `"ArpaBox Indicator"`) instead of hardcoded `"Merged Indicator"`
- `--pine-output` flag on `pines2pine generate-manifest` to set target `.pine` (for metadata extraction)
- Safety guard: `generate-manifest --output` refuses to overwrite `.pine` files with JSON

### Fixed
- `pines2pine` section detector no longer mistakes `"State always updates..."` sentences for STATE section headers — only short headlines (≤3 words before dash) are recognized
- `STEP 1`/`STEP 2`/`STEP 3` section markers in `║` format now correctly detected as LOGIC (were silently falling into FUNCTIONS)
- `pv_ph`/`st_ph` variables now defined before first usage in merged output
- `pines2pine merge <output.pine>` now auto-discovers source engines from `subindicators/` dir instead of treating the merged output as a source engine — fixes cascading `rp_` prefix renames and undeclared identifiers like `_boxTop`

### Removed
- "Save manifest for future use?" prompt from `pines2pine` wizard (use CLI `generate-manifest` instead)

### Changed
- Renamed `MA500.pine` indicator to "ArpaBox — MA" with configurable `input.int` length (default 500)
- Rewrote `pines2pine` wizard UX in `tools_menu.py`: step 1 = select .pine files, step 2 = select output .pine to overwrite
- `pines2pine` wizard now scans all subdirs under `pines_dir` (not just `subindicators/`) for .pine files
- Output step now shows existing top-level .pine files as select list instead of free text input
- Removed convert-to-Python/MQL5 chain prompts from merge wizard

### Added
- Manifest-free auto mode in `pines2pine`: merge .pine files directly without a manifest.json
- Auto-detection of shared symbols (constants, functions) via AST set intersection across engines
- Auto-generation of conflict renames using `{prefix}_{name}` pattern from derived prefixes
- New `pines2pine generate-manifest` subcommand to create manifest.json from .pine files
- `--save-manifest` flag on `pines2pine merge` to persist auto-generated config
- `build_manifest_from_files()` and `manifest_to_dict()` in `merger.py`

### Changed
- `pines2pine merge/scan/list` now accept .pine files directly (in addition to manifest.json)
- Updated `PINES2PINE_UX.md` with new 2-step flow: select files → output .pine

### Added
- Engine filtering in `pines2pine`: `--include`/`-i` and `--exclude`/`-e` flags to select which `.pine` SubIndicators to merge
- Output override in `pines2pine`: `--output`/`-o` flag to set target `.pine` file (overrides manifest)
- New `pines2pine list` subcommand to show available engines from a manifest

### Fixed
- Removed non-existent `BubbleEngine.pine` entry from `manifest.json` that caused `FileNotFoundError` on merge

### Added
- New `VariantBoxEngine.pine` — bar-limited variant of BoxEngine that only processes the last N bars (configurable via `Bar Limit` input, default 500, 0 = no limit)
- Added `Bar Limit` input to `BoxEngine.pine` (default 0 = no limit, >0 = only last N bars)
- Detailed per-tool UX docs in `documentation/interfaces/wizard/ux/tools/`: `PINES2PINE_UX.md`, `PINE2PY_UX.md`, `PINE2MQ5_UX.md`, `DEPLOY_MT5_UX.md`, `CLEAN_UX.md`

### Changed
- Refactored `TOOLS_UX.md` into an index page linking to individual tool detail pages

### Fixed
- Fixed wizard `_execute()` in `wizard/backtest.py` — command builder now dispatches per platform: TV uses `backtest SYMBOLS --period`, eToro uses `bot backtest --symbol`, MT5 drops unsupported flags (`--indicator`, `--strategy`, `--no-cache`, `--symbol`)

### Changed
- Translated all Spanish text (comments, tooltips, input labels, section headers) to English in `scripts/pines/pine/ArpaBox_Strategy.pine`
- Translated all remaining Spanish comments to English in `backtest/visualize.py` — 3 Python comments + 72 JavaScript comments inside f-string HTML template
- Translated last remaining Spanish comments to English in `pine_lib/lexer.py` (10 comments), `pine_lib/parser.py` (2 comments), and `backtest/visualize.py` (1 Python + 10 JS comments inside f-string)
- Translated remaining Spanish comments/text to English in `pines2pine/merger.py`, `pine2mq5/codegen_mq5.py`, `metatrader5/tools/main.py`, and `pine_lib/parser.py`
- Translated all `.py` files from Spanish to English — comments, docstrings, inline comments, error messages, print statements, argparse help strings, LLM prompts, and UI strings across ~30 files in `scripts/tools/`, `scripts/core/arpabox/`, and `scripts/platforms/`
- Translated all Spanish text (docstring, comments, argparse help strings, print messages) to English in `scripts/platforms/etoro/tools/main.py`
- Translated all Spanish text (docstring, print messages) to English in `scripts/platforms/tradingview/tools/main.py`
- Translated all Spanish comments, docstrings, error messages, and section headers to English in `scripts/tools/pine2py/__init__.py`
- Translated all Spanish comments, docstrings, error messages, and CLI help strings to English in `scripts/tools/pine2py/cli.py`
- Translated all Spanish comments, docstrings, and section headers to English in `scripts/tools/pine2py/codegen.py`
- Translated all Spanish comments, docstrings, error messages, and section headers to English in `scripts/tools/pine2py/runtime.py`
- Translated all Spanish comments, docstrings, and error messages to English in `scripts/tools/pine2py/pine_engine.py`
- Translated all Spanish comments, docstrings, and inline comments to English in `scripts/tools/pine2mq5/codegen_mq5.py`
- Translated all Spanish comments, docstrings, error messages, and inline comments to English in `scripts/core/arpabox/analysis.py`
- Translated all Spanish print messages, comments, docstrings, and error messages to English in `scripts/core/arpabox/agent.py`
- Translated entire file to English (system prompt, evaluation prompts, method prompts, fallback values) in `scripts/core/arpabox/llm_analyst.py`
- Translated entire file to English (system prompt, signal evaluation prompts, market analysis prompts, print messages) in `scripts/core/arpabox/llm_bridge.py`
- Translated all Spanish text (docstrings, comments, print messages) to English in `scripts/tools/pines2pine/__init__.py`
- Translated all Spanish docstrings, UI strings, and comments to English in `wizard/logs_menu.py`
- Translated all Spanish docstrings, UI strings, error messages, and comments to English in `wizard/tools_menu.py`
- Translated all Spanish docstrings, UI strings, comments, summary table keys, and validator messages to English in `wizard/backtest.py`
- Translated Spanish comments to English in `backtest/candle_cache.py`
- Translated all Spanish comments, docstrings, error messages, and print messages to English in `backtest/runner.py`
- Translated Spanish JavaScript comments to English in `backtest/visualize.py`
- Translated all Spanish text (docstrings, comments, CLI help strings, print messages) to English in `scripts/tools/pines2pine/cli.py`
- Translated Spanish module docstrings to English in `scripts/tools/pine2py/__main__.py`, `scripts/tools/pine2mq5/__main__.py`, `scripts/tools/pines2pine/__main__.py`
- Translated Spanish inline comments to English in `scripts/tools/pine_lib/settings.py`
- Translated all Spanish docstrings, comments, and HTML attributes to English in `scripts/tools/pine2py/pine_viewer.py`
- Translated all Spanish docstrings, UI strings, argparse help, error messages, and comments to English in `scripts/core/arpabox/wizard/cli.py`
- Translated all Spanish docstrings, error messages, and comments to English in `scripts/core/arpabox/wizard/config.py`
- Translated Spanish docstring and comments to English in `scripts/platforms/etoro/tools/lib/instrument_cache.py`
- Translated Spanish docstrings to English in generated files `scripts/pines/py/ArpaBox_Strategy.py`, `scripts/pines/py/ArpaBox_Indicator.py`, `scripts/tools/pine2py/output_test.py`
- Translated all Spanish text (docstrings, comments, section headers, generated Pine Script header) to English in `scripts/tools/pines2pine/merger.py`
- Translated all comments, tooltips, input labels, and string options in `Scripts/pines/pine/SubIndicators/StructureEngine.pine` from Spanish to English
- Translated all comments, tooltips, and input labels in `Scripts/pines/pine/SubIndicators/PivotEngine.pine` from Spanish to English
- Translated all comments, tooltips, and input labels in `Scripts/pines/pine/SubIndicators/BoxEngine.pine` from Spanish to English

### Added

### Changed
- Translated all Spanish comments, tooltips, and labels to English in `Scripts/pines/pine/SubIndicators/BubbleEngine.pine`
- Initialized `CHANGELOG.md` with Keep a Changelog format and `[Unreleased]` section
- New instruction `changelog.instructions.md` — auto-update CHANGELOG on every code change
- New prompt `changelog.prompt.md` — on-demand entry generation from git history (`#changelog`)

### Changed
- Translated `documentation/interfaces/report/PINE_SETTINGS_EDIT.md` from Spanish to English
- Translated `documentation/interfaces/report/TRADEVIEWER_TECHNICAL.md` from Spanish to English
- Translated `documentation/interfaces/wizard/WIZARD_TODO.md` from Spanish to English
- Translated `documentation/interfaces/wizard/ux/BACKTEST_UX.md` from Spanish to English
- Translated `documentation/interfaces/wizard/ux/CONFIG_UX.md` from Spanish to English
- Translated `documentation/interfaces/wizard/ux/OPERATE_UX.md` from Spanish to English
- Translated `documentation/interfaces/wizard/ux/REPORTS_UX.md` from Spanish to English
- Translated `documentation/interfaces/wizard/ux/TOOLS_UX.md` from Spanish to English

### Fixed

### Removed
