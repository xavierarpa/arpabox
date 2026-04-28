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
- [ ] Bot run: receive the `runId` from the backtest endpoint and link to it directly instead of "first tradingview run". Update `cockpit/backend/src/api/backtest.ts` (`/backtest/run` should return `{ runId, platform, exit_code, stdout, stderr }`) and `tester.component.ts:runBot()` accordingly.
- [ ] Validate `start_date` / `end_date` format on the client before enabling **Run** (regex `^\d{4}-\d{2}-\d{2}$` plus `start <= end`).
- [ ] Pipe `range_mode`, `range_period`, `range_start`, `range_end` through to `/simulator?autorun=1` and have the Simulator honor them in `_applyQueryParamPrefill`. Today Manual replay always falls back to "last N candles".
- [ ] Disable the **Run manual** button while the Simulator is initialising (currently you can double-click and stack two navigations).
- [ ] When `mode` flips to `bot` and the previously selected source is not `yahoo`, the symbol selection clears. Confirm Step 5 summary updates and the user is not silently left with `(none)`.
- [ ] Reset `consoleOutput()` and `errorMsg()` between runs (a previous error sticks if the second run succeeds).

### P1 — Step 7 inline chart for Bot mode
- [ ] Extract the chart panel from `pages/simulator/simulator.component.{ts,html,scss}` into a reusable `ChartPanelComponent` (or a `tester/chart-panel/`). Inputs: `candles`, `trades`, `markers`, `mode`. Outputs: `barChange`, `playbackEnded`. See plan §6.1.
- [ ] Mount the new `ChartPanelComponent` in `tester.component.ts` between Step 6 and Step 8 instead of jumping out to `/logs/.../tradeviewer`.
- [ ] Step 8 ("Generate Report") becomes a button on the inline chart instead of an external nav.
- [ ] Step 9 ("Open Report") only appears once the report has been written.

### P1 — Step 6 progress streaming
- [ ] Add `GET /api/backtest/run/:runId/stream` (SSE) emitting `{ type: 'progress', bar, total }` and `{ type: 'log', line }` so the Tester can render a real progress bar + console tail.
- [ ] Wire `runner.ts` (`packages/core/src/backtest/runner.ts`) to emit progress events through a callback that the API forwards to the SSE stream.
- [ ] Cancel button: `POST /api/backtest/run/:runId/cancel`.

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
- [ ] Preserve Tester selections in `localStorage` so a refresh restores the form.
- [ ] Add `?mode=&source=&symbol=&tf=...` query params on the Tester page itself for shareable URLs.
- [ ] Add an icon-only "Re-run" button on Step 9 that re-uses the same params.
- [ ] Step 5 summary: show the strategy name when mode is Bot.
- [ ] Inline mini-help on Agent / ML cards explaining what is needed to enable them.
- [ ] Replace the centred indeterminate `mat-progress-bar` with a friendlier "Loading config…" placeholder on first paint.

### P2 — Agent / ML modes (deferred per plan)
- [ ] Agent: provider + prompt template fields, `/api/run/.../decision` endpoint, advisory-vs-execute toggle.
- [ ] ML: model artifact picker, online-learning toggle, training-vs-inference switch, decisions log.

### P3 — testing
- [ ] Unit tests for `tester.component.ts`: validation matrix (mode × source × symbols × range), `selectMode` source fallback, `selectSource` symbol reset.
- [ ] Backend test for `/backtest/config` ensuring disabled sources stay disabled and the default falls back correctly.
- [ ] E2E (Playwright) "happy path Manual": pick mode → pick symbol → run → assert chart renders.

---

## Chart screen (`/simulator?autorun=1`) — TODO

### P0 — correctness
- [ ] Reject the route if Tester is not the referrer or `autorun` was not requested. Already redirects to `/tester` when `autorun!=1`; verify this is robust to back-button.
- [ ] When `riskPct` / `capital` are wrong types in query string, fall back to defaults instead of `NaN`.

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
- [ ] `/api/backtest/run/:runId/stream` (SSE): progress + log lines.
- [ ] `/api/backtest/run/:runId/cancel`: kill the spawned process and clean partial artifacts.
- [ ] Migrate `/api/backtests` listing to scan all modes (`logs/<source>/<mode>/`).
- [ ] Add `/api/run/config` alias that returns the same shape as `/api/backtest/config` but documented for the Tester (so the contract is decoupled from "backtest").
- [ ] Validate `range_*` fields server-side (today only `source`, `symbols`, `script`, `session`, `period` are checked).

---

## Out of scope here (tracked elsewhere)

- Trade Viewer Pine polish — see [docs/planning/TRADE_VIEWER_PINE_DIAGNOSIS.md](TRADE_VIEWER_PINE_DIAGNOSIS.md).
- Account Reports unification — see [docs/planning/done/ACCOUNT_REPORT_LOGS_ANALYSIS.md](done/ACCOUNT_REPORT_LOGS_ANALYSIS.md).
- General future improvements — [docs/FUTURE_IMPROVEMENTS_MANUAL.md](../FUTURE_IMPROVEMENTS_MANUAL.md).
