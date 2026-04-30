# Tester Page — TODO

> **Scope:** Everything related to the unified Tester wizard (`/tester`) and the chart it hands off to (`/simulator?autorun=1`). Replaces the old Run/Backtest/Simulator split.
> **Plan:** [BACKTEST_SIMULATOR_UNIFICATION.md](BACKTEST_SIMULATOR_UNIFICATION.md)
> **Status legend:** `[ ]` pending · `[~]` partial / works but rough · `[x]` done (remove when shipping clean)

---

## Current state — short audit (2026-04-28)

### What works today
- **Step 1 Mode:** Manual + Bot are clickable; Agent / ML are stub cards (badge "Soon", disabled).
- **Step 2 Source:** Reactive list from `/api/backtest/config`; only `yahoo` is currently `enabled` (eToro and MT5 are listed as `not implemented`). Bot mode further restricts source to `yahoo` via `sourceAllowedForMode`.
- **Step 3 Instruments:** Single-select for Manual, multi-select for Bot. Symbols come from `config.symbols[source]`.
- **Step 4 Metadata:** Timeframe, range mode (count / period / dates), capital, risk %, max trades, session. For Bot a "Strategy script" select is added. All fields are signal-bound, so `validationError` and the Step 5 summary chips update live.
- **Step 5 Run:** Chip summary + validation message. `Run manual` navigates to `/simulator?autorun=1&...`. `Run bot` calls `/api/backtest/run` and shows a result panel with **Open Report** + **Open Chart** + **All logs**.

### What is missing or weak
- The Tester result for Bot only links out — it never replays the strategy on the chart inside `/tester` (Step 7 of the plan is unimplemented).
- "Running…" (Step 6) is a spinner. There is no progress / streaming output for Bot runs; the request is fire-and-wait until `execFile` exits.
- `runBot` picks "the first `tradingview` run from `/api/backtests`". If two runs land within the same second or another platform's run is newer, the picker can return the wrong one. We should use the `runId` actually produced by the backtest call.
- Storage layout still writes to `logs/<source>/backtest/<runId>/` regardless of `mode`. The plan calls for `logs/<source>/<mode>/<runId>/` with a `manifest.json` declaring `kind: "run"` and `mode`. Listing endpoints (`/api/backtests`, `/api/logs`) only scan `backtest/`.
- MT5 source is hard-coded `enabled: false`. The bridge already lists symbols, but we have no TS adapter that downloads candles for backtests.
- eToro source likewise `enabled: false` for backtests despite the live REST client existing in `packages/etoro`.
- Agent + ML modes are placeholder cards.
- Range-mode "dates" only validates non-empty strings; format errors (`2026-13-40`) reach the backend.
- Simulator handoff drops a few Tester fields (no `range_mode`, no `range_period`, no dates) — Manual replay always uses `count` semantics regardless of what was picked in Step 4.
- The chart screen (`/simulator?autorun=1`) **only supports Manual**. There is no Bot replay yet — the user is sent to `/logs/.../tradeviewer` instead. The two are not the same component (`pages/simulator` vs `pages/logs/trade-viewer`), so feature parity drifts.
- The chart screen still shows "Manual" hard-coded in the strategy meta even when the wizard came from a different scenario; once Bot replay lands this label needs to follow `mode`.
- No keyboard shortcuts on Tester (Enter to run, ⌘K source switch, etc.).
- No deep-link support: refreshing the Tester page resets all selections; no `?mode=...&source=...` params in URL.

---

## Priority — Tester page

### P0 — correctness / reliability

_All P0 correctness items have been addressed. Remaining work is tracked under P1 below._

### P1 — Step 7 inline chart for Bot mode
- [ ] Extract the chart panel from `pages/simulator/simulator.component.{ts,html,scss}` into a reusable `ChartPanelComponent` (or a `tester/chart-panel/`). Inputs: `candles`, `trades`, `markers`, `mode`. Outputs: `barChange`, `playbackEnded`. See plan §6.1.
- [ ] Mount the new `ChartPanelComponent` in `tester.component.ts` between Step 6 and Step 8 instead of jumping out to `/logs/.../tradeviewer`.
- [ ] Step 8 ("Generate Report") becomes a button on the inline chart instead of an external nav.
- [ ] Step 9 ("Open Report") only appears once the report has been written.

### P1 — Step 6 progress streaming
_Done: `POST /api/backtest/run/start` spawns the runner with `ARPABOX_RUN_ID` and returns `{ runId, platform }`. `GET /api/backtest/run/:runId/stream` emits SSE events (`log`, `progress`, `done`). `POST /api/backtest/run/:runId/cancel` kills the child via `SIGTERM`. `packages/tradingview/src/backtester.ts` now emits `[arpabox] progress=N/total symbol=...` per symbol so the bar advances in real time. The Tester subscribes via `EventSource`, drives a determinate `<mat-progress-bar>`, streams stdout/stderr into the console, and exposes a Cancel button while running._

### P1 — storage layout migration
- [ ] Backend: write all Tester runs to `logs/<source>/<mode>/<runId>/` and produce `manifest.json` (`kind: "run"`, `mode`, `source`, `params`).
- [ ] Backend: update listing endpoints (`/api/backtests`, `/api/logs`) to scan all `<mode>/` folders (not just `backtest/`) and surface the `mode` field.
- [ ] Frontend: Logs page becomes mode-aware (badge per kind, link to the correct viewer).
- [ ] Provide a one-shot migration script for existing `logs/<source>/backtest/<runId>/` content.

### P2 — new sources
- [ ] **MT5 source for Tester**: add a Yahoo-compatible adapter in `packages/core/src/data/` that fetches candles via the MT5 bridge. Enable the `mt5` source in `/api/backtest/config` once it works.
- [ ] **eToro source for Tester**: wrap the live client in `packages/etoro/src/data/` so backtests can replay against eToro candles. Enable `etoro` source.
- [ ] Per-source range capabilities (max range, intraday support) already present in the API as `range_capabilities`; surface them in Step 4 (e.g. disable date range when source can't go back further).

### P2 — UX polish
_Done: Tester selections persist via `localStorage` (key `arpabox.tester.form.v1`) and restore on refresh. The wizard mirrors `mode/source/symbol/tf/strategy` to the URL via `router.navigate(..., { replaceUrl: true })` for shareable deep-links; query-param values trump localStorage on first paint. Step 9 now exposes a "Re-run" button that re-issues the run with the same params, the Step 5 summary shows the strategy chip when Bot is selected, the Agent / ML cards carry mini-help tooltips explaining what's missing, and the first-paint indeterminate bar was replaced with a "Loading Tester config…" placeholder._

### P2 — Agent / ML modes (deferred per plan)
- [ ] Agent: provider + prompt template fields, `/api/run/.../decision` endpoint, advisory-vs-execute toggle.
- [ ] ML: model artifact picker, online-learning toggle, training-vs-inference switch, decisions log.

### P3 — testing
_Partial:_
- [x] Backend test for `/backtest/config` ensures the disabled sources stay disabled and the default falls back to `yahoo`. Run validation (rejects unknown source / shell-meta symbols / unknown session / unknown timeframe) is also covered. See `cockpit/backend/src/api/backtest.spec.ts`. Run with `npm test --prefix cockpit/backend`.
- [ ] Unit tests for `tester.component.ts`: validation matrix (mode × source × symbols × range), `selectMode` source fallback, `selectSource` symbol reset. Blocked: cockpit/frontend has no test runner configured today (`@angular/build:unit-test` target needs to be added and vitest+jsdom installed).
- [ ] E2E (Playwright) "happy path Manual": pick mode → pick symbol → run → assert chart renders. Blocked: `@playwright/test` not installed.

---

## Chart screen (`/simulator?autorun=1`) — TODO

### P0 — correctness

_All P0 chart-screen correctness items addressed: route guard via `autorun=1` is in place, and `_applyQueryParamPrefill` rejects non-finite numbers for `count`, `capital`, `risk_pct`, and `max_trades`._

### P1 — feature parity for Bot replay
- [ ] Render strategy markers (entry / exit / SL / TP) for Bot mode replays once `ChartPanelComponent` exists.
- [ ] Show a "decision" tooltip per bar (Pine signal name, indicator values).
- [ ] Speed slider + step buttons must drive the same playback machinery for Manual and Bot.

### P1 — back navigation
- [ ] "Back to config" button (top-left arrow) currently always goes to `/tester`. Preserve the form state via `localStorage` (see Tester P2) so the user does not re-fill everything.
- [ ] Provide a "Save & exit" path so manual trades aren't lost when the user navigates back.

### P2 — UX polish
- [ ] The page title still reads "Simulator". Once the inline `ChartPanelComponent` is extracted, the chart route can disappear and this title becomes irrelevant.
- [ ] Strategy name in the meta-bar is hard-coded `Manual`; once we route Bot replays through here, drive it from query params (`?strategy=...`).
- [ ] Indicator selector and Pine input panel still load on Manual replays. Consider hiding them for the simplest Manual flow until the user opts in.

---

## Backend / API — TODO related to Tester

- [ ] `/api/backtest/run`: return `{ runId, platform }` so the client doesn't have to guess.
- [x] `/api/backtest/run/:runId/stream` (SSE): progress + log lines.
- [x] `/api/backtest/run/:runId/cancel`: kill the spawned process and clean partial artifacts.
- [ ] Migrate `/api/backtests` listing to scan all modes (`logs/<source>/<mode>/`).
- [ ] Add `/api/run/config` alias that returns the same shape as `/api/backtest/config` but documented for the Tester (so the contract is decoupled from "backtest").
- [ ] Validate `range_*` fields server-side (today only `source`, `symbols`, `script`, `session`, `period` are checked).

---

## Out of scope here (tracked elsewhere)

- Trade Viewer Pine polish — see [docs/planning/TRADE_VIEWER_PINE_DIAGNOSIS.md](TRADE_VIEWER_PINE_DIAGNOSIS.md).
- Account Reports unification — see [docs/planning/done/ACCOUNT_REPORT_LOGS_ANALYSIS.md](done/ACCOUNT_REPORT_LOGS_ANALYSIS.md).
- General future improvements — [docs/FUTURE_IMPROVEMENTS_MANUAL.md](../FUTURE_IMPROVEMENTS_MANUAL.md).
