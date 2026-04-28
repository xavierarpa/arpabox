# Run Page Inline Flow Fix Plan

> **Status:** Plan · pending implementation
> **Owner:** Cockpit (frontend + backend)
> **Related:** [`BACKTEST_SIMULATOR_UNIFICATION.md`](BACKTEST_SIMULATOR_UNIFICATION.md), [`../../TODO.md`](../../TODO.md)

---

## Symptoms reported

1. **Clicking _Run_ in Manual mode navigates to `/simulator`.**
   The Simulator page should not exist anymore; everything must happen inside `/run`.
2. **Manual mode fails** with `Simulation failed` (red toast).
3. **Bot mode fails** with `Backtest for source "etoro" is not yet available in the TypeScript runtime. Only "yahoo" (TradingView) is currently supported.`
4. **Steps 6 → 9 (Running / Chart / Report / Open Report) are not implemented inside `/run`.**
   When the user hits _Run_ the page should immediately show the chart inline like the old Simulator did, without leaving `/run`.

---

## Root-cause analysis

### Cause A — `/run` redirects instead of running inline

[`cockpit/frontend/src/app/pages/run/run.component.ts`](../../cockpit/frontend/src/app/pages/run/run.component.ts) currently does, in `run()`:

```ts
if (this.mode() === 'manual') {
  this.runStore.set(cfg);
  this.router.navigate(['/simulator']);   // ← bug: leaves /run
  return;
}
// Bot:
this.api.runBacktest({...}).subscribe({
  next: (res) => {
    if (res.exit_code === 0) this.router.navigate(['/logs']); // ← also leaves /run
  },
});
```

This was a transitional shortcut. The unification plan (steps 6–9) requires the chart, the report controls, and the open-report panel to live inside `/run`.

### Cause B — Default `source` is `etoro` but only `yahoo` is wired

`arpabox.toml`'s `[backtest] source = "etoro"` becomes the default in
[`cockpit/backend/src/api/backtest.ts`](../../cockpit/backend/src/api/backtest.ts) and is propagated to the frontend through `applyDefaults`.

- Backend `/api/simulator/run` (just rewritten): **only `yahoo`** supported.
- Backend `/api/backtest/run` (TypeScript subprocess): **only `yahoo`/TradingView** supported. eToro and MT5 paths exist in `legacy/` (Python) but were never ported.

Result: every default-config Run blows up regardless of mode.

### Cause C — `/run` page has no inline Step-6/7/8/9 UI

The `running-card` and `done-card` slots exist in `run.component.html` but they only hold text + a couple of buttons. There is no:

- progress bar / log streaming for Step 6
- chart canvas + replay controls for Step 7
- "Generate Report" form for Step 8
- "Open Report" panel for Step 9

Until these are added, the page falls back to "redirect somewhere" which is precisely the behaviour the user is complaining about.

---

## Fix plan

The fix is split into four small, verifiable phases. Each phase must end with a clean build + a manual smoke test.

### Phase 1 — Stop redirecting; render Steps 6/7 inline (Manual first)

Goal: clicking _Run_ in **Manual** mode stays on `/run` and shows the candlestick chart from `/api/simulator/run`.

Changes:

- **`cockpit/frontend/src/app/pages/run/run.component.ts`**
  - Remove `this.router.navigate(['/simulator'])`.
  - Add signals: `runCandles = signal<SimulatorCandle[]>([])`, `runBars = signal<SimulatorBar[]>([])`, `runSummary = signal<SimulatorSummary | null>(null)`.
  - In Manual branch, call `this.api.runSimulator(req)` directly and on success set `phase = 'done'` plus the signals.
  - Also default `source` to `yahoo` until eToro/MT5 are wired (see Phase 4 fallback below).
- **`cockpit/frontend/src/app/pages/run/run.component.html`**
  - Inside `@if (phase() === 'done')`, render a new sub-component (or inline block) that hosts the chart.
- **New component (preferred)**: extract the chart logic from `pages/simulator/simulator.component.ts` (lines around `_initChart`, the `ChartManager`/`DrawingManager` wiring) into a reusable standalone component, e.g. `pages/run/components/run-chart.component.ts`. This avoids dragging the entire Simulator page into Run and lets us delete `/simulator` later.
  - Inputs: `candles`, `bars`, `summary`, `mode`.
  - Outputs: `decision` (for Manual click-trade events; can be a no-op stub at first).

Verification:
- `npx ng build --configuration development` passes.
- In dev: select Manual + Yahoo + GOLD + 1H + 1000 candles → click Run → chart appears below the form on the same page. URL stays `/run`.

### Phase 2 — Bot mode runs inline and shows replay chart

Goal: clicking _Run_ in **Bot** mode also stays on `/run` and shows trades on the same chart, replacing the current "navigate to /logs" shortcut.

Changes:

- **`cockpit/backend/src/api/simulator.ts`**: extend POST `/simulator/run` to also handle `strategy != ''`.
  Two options:
  1. **Quick path (recommended)**: import `runBacktestPipeline` from `@arpabox/core` and the chosen strategy module, run it in-process with the Yahoo candles already fetched, and shape the result into the existing `SimulatorRunResponse` (candles + bars + trades + summary). No subprocess.
  2. Slow path: keep the subprocess in `/api/backtest/run` and add a separate streaming endpoint. Defer.
- **`cockpit/frontend/src/app/pages/run/run.component.ts`**
  - Bot branch also calls `runSimulator(req)` (with `strategy` populated) instead of `runBacktest`.
  - Removes `this.router.navigate(['/logs'])`.
  - Reuses the Phase-1 `RunChartComponent` which already understands `bars[].signals` and `trades[]`.

Verification:
- Manual + Bot both stay on `/run`.
- Bot run shows entry/exit markers on the chart; Logs is reachable later via the sidebar.

### Phase 3 — Steps 8 & 9 inline (Generate Report + Open Report)

Goal: after a run completes, the user sees a "Save report" button and, after saving, an "Open report" link — all on `/run`.

Changes:

- **Frontend**: add a small `ReportCardComponent` that shows
  - the auto-generated run name (editable),
  - a `Save report` button calling `POST /api/simulator/save-report` (already implemented),
  - on success, an `Open report` button that navigates to `/logs/<runId>` (or opens a dialog with the report path).
- **Backend**: ensure `save-report` writes to the shared layout `logs/<source>/<mode>/<runId>/` per the unification plan §5.4. The current implementation writes to `logs/simulator/backtest/<name>/`; rename to `logs/<source>/<mode>/<runId>/` so the Logs page picks it up uniformly.
- Update the Logs page to list `<source>/<mode>` runs (cheap follow-up; can be its own commit).

Verification:
- After a Manual or Bot run, _Save report_ creates a folder under `logs/yahoo/manual/<runId>/` or `logs/yahoo/bot/<runId>/` with `summary.json` and (later) `trades.jsonl`.
- _Open report_ navigates to that folder in the Logs page.

### Phase 4 — Default source = `yahoo` everywhere; reject unsupported sources clearly

Goal: never present a default that crashes.

Changes:

- **`cockpit/backend/src/api/backtest.ts`** GET `/backtest/config`: if `arpabox.toml` says `source = "etoro"` or `"mt5"`, override to `"yahoo"` for now (with a log warning) so the form opens on a working source.
  Alternative: update `arpabox.toml`'s default directly. Either is fine; doing both is safest.
- **`cockpit/frontend/src/app/pages/run/run.component.ts`** `applyDefaults`: if the chosen default source is disabled or unsupported, fall back to the first enabled source.
- **`cockpit/backend/src/api/backtest.ts`** POST `/backtest/run`: keep the helpful 400 error already in place. Optionally include a hint in the message: `Use the "Yahoo Finance" source. eToro and MT5 are pending TypeScript port (see TODO.md).`
- **Frontend** `run.component.html`: if the user manually picks `etoro`, show a warning chip "Not yet supported in TypeScript runtime — use Yahoo for now."

Verification:
- Open `/run` on a fresh checkout → defaults are Yahoo + GOLD → click Run → works.

### Phase 5 — Delete `/simulator` page, drop legacy redirects

Once Phase 1–3 land:

- Remove `pages/simulator/` (move re-usable pieces into `pages/run/components/`).
- Remove the `/simulator` route from `app.routes.ts`.
- Remove the `RunConfigStore.consume()` handlers in the now-deleted simulator/backtest pages.
- Remove `/backtest` route too if Phase 2 made it redundant; keep `/api/backtest/run` for the subprocess flow only if Phase 2 went with the slow path.

Verification:
- Sidebar still shows only Run.
- No dead code under `pages/simulator/` or `pages/backtest/`.
- `npm run build` clean both ends.

---

## Out of scope (tracked separately)

- eToro candle fetching in the TypeScript runtime (cache + API client port from `legacy/`).
- MT5 candle fetching (needs the FastAPI bridge wired up).
- Agent and ML modes (planning only; UI cards already disabled).
- Streaming progress (SSE) for Step 6 — current implementation can stay synchronous; add streaming when runs grow long enough to need it.

---

## Acceptance criteria for "feels like the old Simulator"

A user lands on `/run`, picks Manual + Yahoo + GOLD + 1H + 1000, clicks _Run Simulation_, and **on the same page**:

1. The form collapses or moves aside.
2. A loading indicator shows briefly (Step 6).
3. A candlestick chart appears with the fetched candles (Step 7).
4. A `Save report` button is visible underneath (Step 8).
5. After saving, an `Open report` button navigates to the Logs detail (Step 9).

No navigation to `/simulator` or `/logs` happens before the user explicitly asks for it.
