# Account Reports In Logs

## Goal

Allow a user from the account detail page to click a button, generate an immutable account report snapshot, and have that report appear in the Cockpit Logs area as a first-class log entry.

This document is intentionally analytical. It does not propose implementation code. It maps the current architecture, the constraints that already exist in the repo, the realistic options, and the most defensible path forward.

## What Is Already True In This Codebase

### Verified current building blocks

| Path | What it already does |
| --- | --- |
| `cockpit/frontend/src/app/pages/accounts/account-detail/account-detail.component.ts` | Loads live account data, computes equity, risk, side distribution, and renders positions, pending orders, and history. |
| `cockpit/backend/src/api/accounts.ts` | Already exposes `GET /api/accounts/:id/report`, but only as a computed eToro snapshot returned in-memory. It does not save anything under `logs/`. |
| `cockpit/backend/src/api/logs.ts` | Only indexes `logs/<platform>/backtest/<runId>` entries. The Logs page is therefore backtest-centric today. |
| `cockpit/frontend/src/app/pages/logs/logs.component.ts` | Assumes every log card is a backtest run with backtest summary metrics. |
| `cockpit/frontend/src/app/pages/logs/report/report.component.ts` | Builds a backtest report from `summary`, `trades`, `symbols`, `instrument summaries`, and `candles`. It is not a generic report viewer. |
| `cockpit/backend/src/api/simulator.ts` | Already contains a pattern for persisting a generated artifact into `logs/`, although only for simulator summary snapshots. |
| `packages/core/src/backtest/report.ts` | Defines the current backtest artifact contract: per-symbol `summary.json`, `trades.jsonl`, optional candles, plus consolidated run `summary.json`. |

### Existing account report endpoint

The backend already has an account-specific snapshot endpoint:

- `GET /api/accounts/:id/report`

Today that endpoint:

- only supports eToro accounts
- computes a report on demand from live PnL data
- returns account summary, exposure, side distribution, risk, top winners, top losers, and normalized positions
- does not persist the result
- does not create a log folder
- is not surfaced in the frontend

This is important because it means the feature is not starting from zero. The missing part is persistence and integration into Logs, not raw report computation.

### Current Logs contract

The current Logs system is structurally tied to backtests.

The backend enumerates entries under:

```text
logs/<platform>/backtest/<runId>/
```

The frontend expects each listed log item to behave like a backtest run:

- root `summary.json`
- optional per-symbol subfolders
- `trades.jsonl`
- `candles.json`
- instrument summaries
- optional Trade Viewer

This means an account report cannot simply be written as a random JSON file and be expected to appear in Logs.

## Critical Constraint

The current report page is not a generic report renderer.

It is a backtest analytics page.

That matters because the existing `ReportComponent`:

- expects `BacktestSummary`
- derives analytics from closed trades
- expects candles for MAE/MFE and timeline-derived views
- expects per-symbol instrument summaries
- does not consume the backend `report.json` endpoint in practice

There is also a `GET /api/logs/backtests/:platform/:id/report` endpoint in the backend, but the current frontend report page does not rely on that artifact. It uses the backtest summary, trades, symbols, candles, and instrument summaries directly.

Practical implication:

- saving a single `report.json` file is not enough to integrate with the current report page
- forcing an account snapshot into the current backtest report UI would require fake trades or fake candles
- that would be technically brittle and conceptually wrong

## Product Interpretations Of "Account Report"

Before implementation, the team needs to choose which product meaning is intended.

### Interpretation A: Snapshot report

A frozen view of the account at one moment in time.

Typical contents:

- account metadata
- environment
- equity, cash, exposure, unrealized PnL
- open positions
- pending orders
- current risk overview
- optional recent closed history snapshot

This is the most natural interpretation for a button on the account detail page.

### Interpretation B: Session report

A report about account activity over a chosen time range.

Typical contents:

- realized trades over the interval
- realized PnL
- drawdown over the interval
- instrument distribution
- activity timeline

This is more ambitious. It is closer to a live-trading performance report than a simple account snapshot.

### Interpretation C: Audit/export report

A compliance-style archive of the raw account state and history.

Typical contents:

- raw broker payloads
- normalized snapshots
- immutable metadata
- optional signatures or schema versioning

This is useful, but it should not be confused with the first UI feature unless explicitly required.

## Objective Options

### Option 1: Force account reports into the existing backtest shape

Example idea:

- save under `logs/etoro/backtest/<runId>/`
- invent a `summary.json`
- maybe fabricate `trades.jsonl`
- maybe omit candles and disable some charts

Advantages:

- maximum reuse of the existing Logs list and some backend infrastructure
- no need for a new top-level log family

Disadvantages:

- account reports are not backtests
- the report UI expects trade sequences and candles that snapshots do not naturally have
- MT5 and eToro parity becomes awkward because the contract is already semantically wrong
- future maintenance cost is high because the data model would be lying about what the artifact actually is

Verdict:

- not recommended

### Option 2: Add a parallel account-report log family

Example idea:

- keep backtest logs exactly as they are
- add a new log family for account reports
- render them as logs, but with their own detail view and their own card metadata

Example folder shape:

```text
logs/etoro/account/<reportId>/
logs/metatrader5/account/<reportId>/
```

Advantages:

- semantically correct
- minimal disruption to existing backtest flows
- easy to start with eToro snapshots and later add MT5 parity
- easy to evolve into a more generic logs system later

Disadvantages:

- requires new backend endpoints and a new frontend detail page
- Logs list must become type-aware instead of assuming everything is a backtest

Verdict:

- recommended as the best near-term solution

### Option 3: Generalize Logs into a type registry

Example idea:

- define a generic log entry manifest
- backtests, account reports, signal sessions, and future artifacts all become log types
- the Logs page becomes a registry browser rather than a backtest browser

Advantages:

- strongest long-term architecture
- future-proofs the cockpit for more artifact types
- prevents repeated special cases later

Disadvantages:

- larger refactor than the requested feature needs
- higher coordination cost across backend, dashboard, logs page, and routing

Verdict:

- good long-term direction
- probably too large for the first implementation unless the team explicitly wants the broader refactor now

## Recommended Path

The most objective path is:

1. Treat account reports as a new first-class log kind, not as fake backtests.
2. Reuse the existing `GET /api/accounts/:id/report` snapshot builder as the eToro source of truth.
3. Add persistence on the backend so a report becomes a saved artifact under `logs/`.
4. Add a dedicated Account Report detail view in the frontend.
5. Extend the Logs list to show both backtests and account reports, while preserving existing backtest behavior.

This gives the requested user outcome without corrupting the current backtest model.

## Why This Recommendation Is Strong

Because it matches what the code already says.

- The account detail page already contains the right domain data.
- The backend already knows how to compute an eToro account snapshot.
- The Logs area already knows how to persist and index artifacts, but only for backtests.
- The current report UI is not suitable for account snapshots without distortion.

So the clean solution is not to bend the snapshot into a backtest. The clean solution is to make Logs aware of a second artifact type.

## Proposed Artifact Contract

### Recommended folder layout

```text
logs/
  etoro/
    account/
      2026-04-21_154500_demo_1e644e59/
        manifest.json
        summary.json
        positions.json
        pending-orders.json
        history.json
        raw-report.json
  metatrader5/
    account/
      2026-04-21_160200_demo_274ac072/
        manifest.json
        summary.json
        positions.json
        pending-orders.json
        history.json
        raw-report.json
```

Why `logs/<platform>/account/<reportId>` is better than nesting `demo/real` in the path:

- it matches the existing `logs/<platform>/<kind>/<id>` pattern better
- it keeps the path depth stable
- environment can be stored in metadata instead of affecting filesystem traversal rules
- it makes the eventual generalization to multiple log kinds easier

### Recommended files

#### `manifest.json`

Purpose:

- canonical descriptor for the log entry
- used by the Logs list to know what kind of artifact this is

Suggested fields:

```json
{
  "kind": "account-report",
  "schema_version": 1,
  "platform": "etoro",
  "environment": "demo",
  "account_id": "1e644e59",
  "account_label": "Demo eToro",
  "generated_at": "2026-04-21T15:45:00.000Z",
  "name": "2026-04-21 15:45 Demo Snapshot",
  "history_included": true,
  "source": "api/accounts/:id/report"
}
```

#### `summary.json`

Purpose:

- small, index-friendly snapshot used for the Logs list card

Suggested fields:

```json
{
  "equity": 10234.12,
  "available_cash": 7200.40,
  "total_invested": 3010.25,
  "unrealized_pnl": 23.47,
  "total_fees": 4.82,
  "position_count": 6,
  "positions_without_sl": 1,
  "total_max_loss": 188.20,
  "max_loss_pct_of_equity": 1.84,
  "history_entries": 42
}
```

#### `positions.json`

Purpose:

- frozen normalized open-position table for the report detail page

#### `pending-orders.json`

Purpose:

- snapshot of pending orders if the platform supports them

#### `history.json`

Purpose:

- optional snapshot of recent closed trades or closed deals

This should be optional because history may be unavailable or large.

#### `raw-report.json`

Purpose:

- persisted raw payload from the normalized backend builder
- useful for debugging and future migrations

## What Can Be Reused Directly

### Reusable now

- eToro account snapshot generation from `GET /api/accounts/:id/report`
- logs base directory resolution
- file write patterns already used in simulator and backtest flows
- current account detail computed metrics and tables as the source UI model

### Not reusable directly

- `LogsComponent` card assumptions for backtests
- `ReportComponent` backtest analytics page
- dashboard recent runs widgets, which are explicitly backtest-oriented

## Backend Changes That Would Be Needed

### 1. Extract account snapshot building into a reusable helper

Today the eToro account snapshot logic is embedded directly inside `GET /api/accounts/:id/report`.

For a save flow, the clean approach would be:

- move report construction into a reusable helper
- use that helper from both:
  - `GET /api/accounts/:id/report`
  - `POST /api/accounts/:id/report/save`

This avoids drift between previewed reports and persisted reports.

### 2. Add persistence endpoint

Suggested endpoint:

- `POST /api/accounts/:id/report/save`

Suggested request body:

```json
{
  "name": "optional custom name",
  "includeHistory": true,
  "maxHistoryItems": 100,
  "openAfterCreate": true
}
```

Suggested response:

```json
{
  "ok": true,
  "kind": "account-report",
  "platform": "etoro",
  "id": "2026-04-21_154500_demo_1e644e59",
  "path": "logs/etoro/account/2026-04-21_154500_demo_1e644e59",
  "generatedAt": "2026-04-21T15:45:00.000Z"
}
```

### 3. Add Logs endpoints for account reports

Conservative option:

- keep existing backtest endpoints untouched
- add parallel endpoints such as:
  - `GET /api/logs/account-reports`
  - `GET /api/logs/account-reports/:platform/:id`
  - `DELETE /api/logs/account-reports/:platform/:id`
  - `PATCH /api/logs/account-reports/:platform/:id/rename`

Why this is safer than changing `GET /api/logs/backtests` immediately:

- no risk of breaking the existing Logs page while the new flow is being built
- easier to phase the feature
- easier to test independently

### 4. Add MT5 parity builder

The current account report endpoint is eToro-only.

If this feature is meant to apply to account detail generically, MT5 needs its own normalized report builder using:

- `accountInfo`
- `positions`
- `orders`
- `closedDeals` if history is included

If MT5 is not in phase 1, the document should say so explicitly in the implementation plan to avoid ambiguity.

## Frontend Changes That Would Be Needed

### 1. Add a button in account detail

Natural location:

- the existing header action area next to the manual trading button

Possible labels:

- `Create Report`
- `Save Snapshot`
- `Create Account Report`

The label should reflect that this is a persisted snapshot, not a live dashboard refresh.

### 2. Decide whether creation is one-click or dialog-driven

#### One-click

Advantages:

- fastest flow
- best when the report always has a generated name

Disadvantages:

- no control over including history
- harder to add notes or naming later

#### Small dialog

Suggested fields:

- report name
- include history toggle
- max history items
- optional note

Advantages:

- future-proof
- makes the artifact explicit before saving

Disadvantages:

- slightly slower flow

For this feature, a small dialog is probably the better UX if history inclusion is configurable.

### 3. Add a dedicated account-report detail page

This page should not be a modified clone of the backtest report page.

It should be a dedicated snapshot viewer composed from sections that fit the data:

- metadata header
- summary cards
- exposure table
- side distribution block
- risk block
- open positions table
- pending orders table
- optional history table
- optional raw JSON/debug download action

### 4. Extend the Logs list

The current Logs page can evolve in one of two ways.

#### Separate sections

- Recent Backtests
- Account Reports

Advantages:

- lowest cognitive load
- minimal card logic branching

#### Unified list with type chips

- one log list
- each card tagged as `Backtest` or `Account Report`
- filters include kind

Advantages:

- cleaner long-term model
- aligns with a future generic logs registry

If the goal is minimal-change first delivery, separate sections are the safest first implementation.

## Why Reusing The Current Report Page Is A Bad Fit

This point is important enough to state explicitly.

The current Cockpit report page should not be reused directly for account reports because:

- it expects backtest summary semantics
- it expects closed-trade analytics
- it expects candles for charting and MAE/MFE derivation
- it expects per-symbol instrument summaries
- it is not powered by a generic persisted report document

Trying to push account snapshots through that component would either:

- produce many empty sections
- require special-case branches everywhere
- or force fake data into a backtest model

All three outcomes are weaker than creating a dedicated account-report detail page.

## Existing Live Log Folders Under `logs/etoro/demo` And `logs/etoro/real`

The repo already contains live log folders such as:

- `logs/etoro/demo/analysis`
- `logs/etoro/demo/state`
- `logs/etoro/demo/orders`
- `logs/etoro/real/...`

Important observation:

- these exist on disk
- but they are not part of the Cockpit Logs browsing contract today

Conclusion:

- they may be useful as inspiration or raw inputs later
- but they should not be treated as the UI contract for this feature unless they are formalized first

The new account report flow should define its own explicit artifact shape instead of implicitly depending on these folders.

## Suggested Delivery Phases

### Phase 0: Agree on scope

Decide:

- snapshot only vs history-enriched snapshot
- eToro only vs eToro + MT5 in phase 1
- separate logs section vs unified list

### Phase 1: eToro snapshot persistence

Implement:

- backend save endpoint
- account-report artifact writer
- logs listing endpoint for account reports
- create-report button in account detail

### Phase 2: Account report detail viewer

Implement:

- dedicated route
- dedicated page component
- account-report read endpoint

### Phase 3: Logs page integration

Implement:

- card rendering for account reports
- filters for log kind
- delete/rename support if desired

### Phase 4: MT5 parity

Implement:

- MT5 account snapshot builder
- history inclusion using closed deals

### Phase 5: Optional dashboard integration

Only if product wants it:

- recent account reports on dashboard
- account report counts in platform overview

This should be optional, not part of the initial core feature.

## Validation And Testing Requirements

### Backend

- unit test the artifact writer
- test report folder naming and collision handling
- test save endpoint for eToro
- test read/list/delete endpoints
- test history omission when permissions are missing

### Frontend

- route smoke test for the account report detail page
- list rendering test for mixed log kinds
- button flow test from account detail to saved log

### Manual validation

- create a report from an eToro account detail page
- confirm it appears in Logs
- open it successfully
- confirm the persisted artifact still renders after refresh
- confirm delete and rename behavior if supported

## Risks And Tradeoffs

### 1. History permissions

eToro history may be unavailable for some tokens.

Implication:

- history must be optional
- the artifact should record whether history was included or unavailable

### 2. Snapshot consistency

If positions, orders, and history are fetched from separate API calls, they may represent slightly different moments.

Implication:

- the artifact should include `generated_at`
- the system should accept that the snapshot is near-atomic, not perfectly atomic

### 3. Large history payloads

Full history snapshots can become large.

Implication:

- default to a capped history set or a toggle
- avoid storing unbounded history by default

### 4. MT5 parity pressure

If phase 1 ships eToro-only while the UI exposes the button for every account, the experience will be inconsistent.

Implication:

- either hide/disable for MT5 until ready
- or build both snapshot builders before release

### 5. Schema drift

Once account reports are persisted, their structure becomes part of the product.

Implication:

- add a schema version in `manifest.json`
- keep `raw-report.json` for migration safety

## Recommended Final Decision

If the goal is to deliver this feature cleanly and with low architectural regret, the best choice is:

- implement account reports as a new log kind
- persist them server-side under `logs/<platform>/account/<reportId>`
- reuse the existing account snapshot builder as the eToro source
- create a dedicated account-report detail page
- extend the Logs list to show account reports alongside backtests

What should not be done:

- do not fake account reports as backtests
- do not rely on `report.json` alone and assume the current report UI will render it
- do not build the artifact entirely in the frontend

## Short Conclusion

The feature is feasible with the current codebase.

The code already contains the hardest domain-specific piece for eToro: a computed account snapshot endpoint. The real work is turning that snapshot into a saved artifact and teaching the Logs area that not every log is a backtest.

That is why the most objective solution is to add a first-class `account-report` log family, not to squeeze the feature into the existing backtest report pipeline.