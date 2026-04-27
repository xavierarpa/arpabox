# Backtest + Simulator Unification

> **Status:** Planning · not yet implemented
> **Owner:** Cockpit (frontend + backend) + `packages/core`
> **Related:** [`TODO.md`](../../TODO.md), [`docs/planning/done/UI_PLAN.md`](done/UI_PLAN.md), [`docs/planning/done/ACCOUNT_REPORT_LOGS_ANALYSIS.md`](done/ACCOUNT_REPORT_LOGS_ANALYSIS.md)

---

## 1. Goal

Unify the two existing flows — **Simulator** (manual, candle-by-candle replay with chart) and **Backtest** (subprocess strategy runner that emits a report) — into a single wizard-style page driven by a clear sequence of steps:

1. Mode (Manual / Bot / Agent / Machine Learning)
2. Data Source (eToro / Yahoo / MetaTrader 5)
3. Instrument(s) — depends on the data source
4. Metadata (timeframe, range, capital, risk, session, strategy params, etc.)
5. Run button
6. Running... (progress / streaming output)
7. Chart (Simulator-style replay)
8. Generate Report
9. Open Report

The **mode** picks the engine that drives candle-by-candle progression. The rest of the pipeline (data fetch, chart, report, logs integration) is shared.

---

## 2. Why unify

Today the two flows duplicate substantial logic and confuse the user:

| Concern | Simulator (current) | Backtest (current) |
|---|---|---|
| Page | [`cockpit/frontend/src/app/pages/simulator`](../../cockpit/frontend/src/app/pages/simulator) | [`cockpit/frontend/src/app/pages/backtest`](../../cockpit/frontend/src/app/pages/backtest) |
| Backend | [`cockpit/backend/src/api/simulator.ts`](../../cockpit/backend/src/api/simulator.ts) (stub) + legacy [`legacy/cockpit-backend/api/simulator.py`](../../legacy/cockpit-backend/api/simulator.py) | `cockpit/backend/src/api/backtest.ts` + `packages/core` runner |
| Engine | Manual click trades, optional Pine indicator overlays | Pine strategy via `runBacktestPipeline` ([`packages/core/src/backtest/runner.ts`](../../packages/core/src/backtest/runner.ts)) |
| Sources | eToro, Yahoo | eToro, Yahoo |
| Output | In-memory + optional `saveSimulatorReport` snapshot | `logs/<platform>/backtest/<runId>/{summary.json,trades.jsonl,...}` |
| Chart | Yes (lightweight-charts replay) | No |
| Report | Partial (summary only) | Full (metrics + Monte Carlo + consolidated) |

**Pain points:**

- A user who wants to *see the bot decide* on a chart has no path: backtest renders a static report, simulator only allows manual clicks.
- Two configuration forms, two symbol lists, two range pickers, drift between them.
- "Save report" from simulator writes a different folder layout than backtest, breaking the Logs page contract.
- Adding **Agent** (LLM) or **Machine Learning** modes today would mean a third and fourth page.

A single unified flow with a `mode` switch is the correct architectural fix.

---

## 3. Conceptual model

Treat every run as a **session** that progresses through candles. The `mode` decides *who* makes decisions on each bar:

```
   ┌──────────────┐  for each bar  ┌─────────────────────────┐
   │ Candle feed  │ ─────────────▶ │ Decision engine (mode)  │ ─▶ trades
   └──────────────┘                └─────────────────────────┘
        ▲                                      │
        │                                      ▼
   Data Source                          Chart + live stats
```

| Mode | Decision engine | Inputs | UX |
|---|---|---|---|
| **Manual** | Human clicks "Take Trade" | User input | Step / Play / Speed slider |
| **Bot** | Pine strategy script (deterministic) | Strategy file + params | Step / Play / Run-all |
| **Agent** | LLM bridge per bar (or per N bars) | Prompt + market context | Step / Play (slow) — LLM rate-limited |
| **Machine Learning** | Trained model + online learning hook | Model file + training config | Step / Play; can run in "training" or "inference" mode |

The candle-by-candle loop (`currentBar` index) and the chart are the same in every mode — Simulator's existing replay infrastructure is the foundation.

---

## 4. Step-by-step UX specification

The page replaces both `/simulator` and `/backtest` routes with `/run` (working name; final route TBD). Each step is a vertical section with collapsible state. Earlier steps stay visible (read-only summary) while later steps are configured.

### Step 1 — Mode

Single-select cards:

```
┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
│   Manual    │ │     Bot     │ │    Agent    │ │  ML (beta)  │
│  Click      │ │  Strategy   │ │  LLM        │ │  Model      │
│  trades     │ │  script     │ │  per bar    │ │  + learning │
└─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘
```

- Selecting the mode unlocks Step 4 fields specific to that mode.
- `Manual` is the default (fastest path, no extra config).
- `Agent` and `ML` show a "beta" badge and short disclaimer (rate limits / cost).

### Step 2 — Data Source

| Source | Status | Notes |
|---|---|---|
| `etoro` | enabled | live REST; symbol list from `scripts/platforms/etoro/config/instruments.json` |
| `yahoo` | enabled | offline-friendly; intraday limited to ~60 days |
| `metatrader5` | new | uses MT5 bridge ([`scripts/platforms/metatrader5/bridge`](../../scripts/platforms/metatrader5/bridge)); intraday + tick history |

Each source declares its capabilities (range modes, max range, intraday support, live tick availability) so Steps 3 and 4 can adapt.

### Step 3 — Instruments

Driven by Step 2:

- Multi-select with grouping (Forex / Indices / Crypto / Commodities / Stocks).
- Custom symbol input (comma-separated) for power users.
- Instrument list is paged/filterable when long (MT5 can have 1000+ symbols).
- Per-instrument metadata badge (point value, pip size, lot step) shown when available.

> Manual mode allows only **one** instrument (chart is single-pane). Bot/Agent/ML allow many.

### Step 4 — Metadata

A single accordion grouping all knobs. Fields shown depend on mode and source:

**Always:**

- Timeframe (`1m`, `5m`, `15m`, `1H`, `4H`, `1D`, `1W` — filtered by source)
- Range mode: `count` (last N candles) | `period` (1m/3m/6m/1y/...) | `dates` (start → end)
- Capital, risk %, max trades
- Session filter (`always` / `strict` / `extended`)
- Use cache (yes/no)

**Bot only:**

- Strategy file (dropdown of `.py` / `.pine` strategies under `scripts/pines/`)
- Strategy inputs (auto-generated from script's `input.*` declarations)

**Agent only:**

- LLM provider + model
- Prompt template (preview)
- Decision interval (every N bars)
- "Can execute" toggle vs "advisory only"

**ML only:**

- Model artifact (file picker)
- Inference vs training mode
- Online-learning toggle + checkpoint folder

### Step 5 — Run button

- Disabled until validation passes.
- Shows a one-line summary: `Mode · Source · Symbols · Timeframe · Range · Capital`.
- Clicking transitions the page into Step 6 (no navigation; same page, different phase).

### Step 6 — Running...

- Progress bar (per-bar for single-instrument runs; per-instrument for multi).
- Streaming console output (subprocess stderr/stdout for Bot mode; structured progress events for others).
- Cancel button (sends abort signal; cleans up partial artifacts).

### Step 7 — Chart

- Reuses the existing Simulator chart (lightweight-charts).
- Manual mode: same as today (Take Trade panel, SL/TP drag, transport bar).
- Bot/Agent/ML: chart is a *replay viewer* of the completed run, with markers for entries/exits and tooltips per bar showing the engine's reasoning (Pine signals, LLM rationale, ML feature vector).
- Speed slider + step buttons drive the playback regardless of mode.

### Step 8 — Generate Report

- Single button: `Generate Report`.
- Prompts for a name (default = auto-stamped `YYYY-MM-DD_HHMM_<mode>_<symbols>`).
- Writes to `logs/<source>/<mode>/<runId>/` using the **shared report contract** (see §5).
- Surfaces in the Cockpit `Logs` page with mode-aware metadata.

### Step 9 — Open Report

- Opens the Logs detail view for the saved run.
- Includes "Open Folder" (filesystem) and "Open Trade Viewer" actions.
- Links back: a `Run again with same config` button restores Steps 1–5.

---

## 5. Backend: unified contracts

### 5.1 New endpoints (replace simulator + backtest)

```
GET  /api/run/config                    → modes, sources, symbols, scripts, timeframes...
POST /api/run/start                     → start a session, returns runId
GET  /api/run/:runId/stream             → SSE: progress + bar events + logs
POST /api/run/:runId/decision           → manual/agent decision injection
POST /api/run/:runId/cancel
POST /api/run/:runId/save-report        → finalize artifacts under logs/
GET  /api/run/:runId                    → status snapshot
```

The existing `/api/simulator/*` and `/api/backtest/*` endpoints remain as deprecated aliases for one release and then are removed.

### 5.2 Run request shape

```ts
interface RunStartRequest {
  mode: 'manual' | 'bot' | 'agent' | 'ml';
  source: 'etoro' | 'yahoo' | 'metatrader5';
  symbols: string[];
  timeframe: string;
  range: { mode: 'count'; count: number }
        | { mode: 'period'; period: string }
        | { mode: 'dates'; start: string; end: string };
  capital: number;
  riskPct: number;
  maxTrades: number;
  session: 'always' | 'strict' | 'extended';
  useCache: boolean;
  strategy?: { file: string; inputs: Record<string, unknown> };  // bot
  agent?: { provider: string; model: string; intervalBars: number; canExecute: boolean }; // agent
  ml?: { modelPath: string; mode: 'inference' | 'training'; online: boolean };             // ml
}
```

### 5.3 Run lifecycle (server)

```
created → fetching-data → running → completed | cancelled | error
                                ↘ awaiting-decision (manual/agent only)
```

A run is an in-memory session keyed by `runId`. Candles are streamed bar-by-bar to the SSE channel. Manual decisions block the loop until the client posts back. Bot/ML run as fast as the chosen `speed` parameter allows (or `instant` for full backtest semantics).

### 5.4 Storage layout (shared report contract)

```
logs/<source>/<mode>/<runId>/
├── manifest.json                # kind=run, schema_version, mode, source, params...
├── summary.json                 # consolidated metrics + monte_carlo + final_equity
├── candles.json                 # if single instrument (small enough)
├── trades.jsonl                 # all trades (mode-tagged)
└── <symbol>/                    # per-instrument detail (multi-symbol runs)
    ├── candles.json
    ├── trades.jsonl
    ├── summary.json
    └── decisions.jsonl          # mode-specific (LLM rationales / ML predictions)
```

This is a strict superset of the existing backtest layout, with two additions:

- A top-level `manifest.json` declaring `kind: "run"` and the `mode`, so the Logs page can render mode-aware cards (today the Logs page implicitly assumes `kind: "backtest"`).
- Optional `decisions.jsonl` for Agent/ML traceability.

The Logs page must become **kind-aware** (same observation as [`ACCOUNT_REPORT_LOGS_ANALYSIS.md`](done/ACCOUNT_REPORT_LOGS_ANALYSIS.md)).

### 5.5 Report generation reuse

`generateReport` and `generateConsolidatedReport` in [`packages/core/src/backtest/report.ts`](../../packages/core/src/backtest/report.ts) already produce the right shape. Wire each mode to feed `BacktestResult` (or an extension `RunResult` with the same `trades` + `equityCurve` + `initialCapital`) into them.

---

## 6. Frontend architecture

### 6.1 Component tree

```
RunPageComponent
├── ModeStepComponent             (Step 1)
├── SourceStepComponent           (Step 2)
├── InstrumentsStepComponent      (Step 3)
├── MetadataStepComponent         (Step 4)
│   ├── BotMetadataPanel
│   ├── AgentMetadataPanel
│   └── MlMetadataPanel
├── RunButtonBar                  (Step 5)
├── RunningPanelComponent         (Step 6)   — progress + console SSE
├── ChartPanelComponent           (Step 7)   — extracted from simulator
└── ReportActionsComponent        (Steps 8 + 9)
```

`ChartPanelComponent` is the existing Simulator chart, lifted into a shared module so it can render either:

- a *live* run where the user drives playback, or
- a *replay* of a finished run loaded from `logs/`.

### 6.2 State

A single `RunStore` (signal-based) holds:

```ts
{
  step: 1..9;
  config: RunStartRequest;
  runId: string | null;
  phase: 'config' | 'fetching' | 'running' | 'paused' | 'done' | 'error';
  bars: Candle[];
  currentBar: number;
  trades: Trade[];
  equity: number[];
  decisions: DecisionEvent[];   // agent rationales, ml predictions
  summary: BacktestSummary | null;
  error: string | null;
}
```

This replaces both the simulator's local signals and the backtest's `output` signal.

### 6.3 Routing

- `/run` → wizard.
- `/run/:runId` → loads an existing run (replay mode); jumps directly to Step 7.
- `/simulator` and `/backtest` redirect to `/run` for one release, then are removed.

---

## 7. Mode-by-mode implementation notes

### 7.1 Manual

- Already implemented end-to-end. The unification is mostly *moving* code into the new page and adopting the shared report contract for "Save Report".
- Risk: the `Save Report` path today writes summary-only JSON; switching to the shared contract means generating `trades.jsonl` from `manualTrades` (logic exists in legacy [`legacy/cockpit-backend/api/simulator.py`](../../legacy/cockpit-backend/api/simulator.py) — port it).

### 7.2 Bot

- Reuse `runBacktestPipeline` from `@arpabox/core`.
- New requirement: emit per-bar progress events (`currentBar`, `equityNow`, `lastTrade?`) over SSE so the chart can replay live.
- Strategy script picker: list `.pine` strategies (filter out `indicator(...)` files — see legacy `_is_strategy_pine`).

### 7.3 Agent (LLM)

- Adapter sits between the candle loop and an LLM bridge.
- Per `intervalBars`, build a context window (recent candles + indicator values + open positions) and ask the LLM for `BUY`/`SELL`/`HOLD` + reasoning.
- Decisions and rationales saved to `decisions.jsonl` for audit.
- Hard rate-limit: configurable `max LLM calls per run` to bound cost.
- **Open question:** whether the LLM places trades directly or returns advisory signals fed to the same `OrderManagerBase` used by Bot mode. Recommend the second — keeps execution code one path.

### 7.4 Machine Learning

- Two sub-modes:
  - **Inference:** load a trained model, predict per bar, treat predictions as Bot-style signals.
  - **Training:** run the loop while updating the model with realized PnL as reward / label. Saves checkpoints.
- Out of scope for v1; ship a stub UI that explains it's "coming soon" but reserve the data shape.

---

## 8. Migration plan

Order matters — each step is independently shippable.

1. **Extract `ChartPanelComponent`** from `simulator.component.ts` into a shared module. No behavior change.
2. **Define the `RunStartRequest` + report contracts** in `@arpabox/core` (or a new `@arpabox/cockpit-shared`). Add `manifest.json` writer to `packages/core/src/backtest/report.ts`.
3. **Build the new `/run` page** with Steps 1–5 only, supporting **Manual + Bot** modes, calling the existing simulator/backtest endpoints under the hood.
4. **Add `/api/run/start` + SSE** in the backend, port simulator's manual logic and backtest's runner behind it. Deprecate old endpoints.
5. **Wire Step 6 streaming** + Step 7 chart replay.
6. **Migrate Save Report** to the shared layout. Update Logs page to read `manifest.json` and render mode-aware cards.
7. **Add MetaTrader 5 source** (Step 2) using the MT5 bridge for candle fetching.
8. **Add Agent mode** (Step 1 + Step 4 panel + adapter).
9. **ML mode stub** in Step 1, full implementation later.
10. **Remove deprecated endpoints and pages.**

Each step keeps the app shippable. Steps 1–6 are the bulk of the work.

---

## 9. Open questions

- **Run isolation:** in-process (Hono server hosts the loop) vs. subprocess (current backtest). In-process gives a much better SSE and chart story; subprocess is more crash-isolated. Recommend in-process for v1, with a hard timeout + memory cap per run.
- **Concurrent runs:** allow N parallel runs or queue them? Suggest queue of 1 with a clear "busy" indicator initially; revisit if needed.
- **Multi-symbol chart:** Manual mode is single-pane. Bot/Agent/ML may run on many symbols — the chart should default to one symbol with a switcher, not split panes.
- **Agent cost gating:** require explicit user confirmation before any run that will issue >N LLM calls.
- **ML data pipeline:** lives where? `packages/core/src/ml/` is the natural home, but the model artifact format and training loop are still undecided.
- **Naming:** `/run` is generic. Alternatives: `/lab`, `/arena`, `/session`. User decision.

---

## 10. Out of scope (intentionally)

- Live (paper or real) trading on the new page — that stays in the existing live trading flows. The unified page is for **historical / replay / what-if** scenarios.
- Account reports — already covered by the parallel work in [`ACCOUNT_REPORT_LOGS_ANALYSIS.md`](done/ACCOUNT_REPORT_LOGS_ANALYSIS.md).
- Strategy *editing* — the unified page consumes existing scripts; editing them stays in the Pine tools area.

---

## 11. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Simulator regressions while extracting the chart panel | Keep `simulator.component.ts` working until Step 5 is ready; add visual regression smoke tests on the chart. |
| Backtest report consumers in the Logs page break when `manifest.json` is added | Make `manifest.json` optional and infer `kind: "backtest"` when missing for legacy runs. |
| SSE proxying through Angular dev proxy / Hono | Confirm `proxy.conf.json` flushes streaming responses; add a smoke test. |
| Agent mode unbounded LLM cost | Hard cap on calls per run, dry-run preview, explicit confirmation UI. |
| Multi-symbol Bot mode UX gets noisy on the chart | Default to single-symbol view with a dropdown; only show consolidated metrics on the report. |

---

## 12. Acceptance criteria (v1 — Manual + Bot only)

- A user can start at `/run`, pick `Manual`, `Yahoo`, `XAUUSD`, `1H`, last 1000 candles, click Run, and reach the same chart experience as today's Simulator.
- A user can start at `/run`, pick `Bot`, `Yahoo`, `XAUUSD` + `EURUSD`, `1H`, last 1000 candles, pick `ArpaBox_Strategy.pine`, click Run, watch a live progress bar, then see the chart replay with entry/exit markers.
- After either run, `Generate Report` produces an entry under `logs/yahoo/manual/...` or `logs/yahoo/bot/...` that the Logs page renders correctly with a mode-aware badge.
- `/simulator` and `/backtest` redirect to `/run`.
- No regressions in existing backtest report metrics (same `summary.json` numbers for the same inputs).
