# Operate Page — Design & UX Plan

> Status: planning, no code changes yet
> Scope: design the `/operate` cockpit page where users manage and monitor accounts that trade **autonomously** (without manual intervention).
> Related work already in place:
> - `Accounts` page → CRUD of broker connections (eToro, MT5).
> - Read/write detection per platform (`detectEtoroReadonly`, MT5 `tradeAllowed`).
> - MT5 auto-register loop on enabled accounts.
> - Backtest / Tester / Simulator → strategy validation pipeline.
> - Pine → JS / MQ5 transpilation (strategy is portable).

This document is **analysis-only**. It explores UI, UX, data model and backend behaviour before any implementation.

---

## 1. Conceptual framing

### 1.1 What "Operate" is

`Operate` is the **runtime cockpit** for accounts that ArpaBox is allowed to trade on its own. It is the only page where the system:

- Holds an active engine in memory that consumes market data.
- Issues real (or demo) orders.
- Manages risk live (sizing, SL, TP, trailing).
- Persists journal logs comparable to the ones produced by the Tester / Backtest.

It is **not**:

- A place to browse historical accounts (that's `Accounts`).
- A place to backtest or replay strategies (that's `Tester` / `Simulator`).
- A place to read static logs (that's `Logs`).

### 1.2 What "Operate" is NOT (boundaries)

To keep the page coherent, the following must stay **outside**:

- Manual one-click trades → already covered by the `Accounts → Manual Trade` dialog.
- Strategy editing → handled in `Pines`.
- Account credentials editing → handled in `Accounts`.
- Cold backtest configuration → handled in `Tester`.

`Operate` only consumes accounts that are already configured, validated, and writable.

### 1.3 Three operational modes

The CLI wizard already exposes these. The UI should mirror them with a single, explicit selector per account session:

| Mode | Trades placed? | Data source | Use case |
|------|----------------|-------------|----------|
| `paper` (paper-trading) | No (simulated locally) | Live ticks of a real broker (read-only is enough) | Smoke-test a strategy on live data without committing capital, even if the account is read-only. |
| `demo` | Yes, but to a demo broker account | Live ticks of demo server | Full integration test; the account must be `read-write demo`. |
| `real` | Yes, real money | Live ticks of real server | Production. The account must be `read-write real`. |

Two derived guarantees the page must enforce:

- A `real` session **cannot** start unless the account is verified `read-write` AND environment is `real`.
- A `demo` session must verify the account is in `demo` env (refuse to demo-trade against real for safety).
- `paper` mode is always allowed, even on read-only accounts, because no real order leaves the cockpit.

---

## 2. Read-write requirement

### 2.1 Why it matters

The user's request highlights this: an account can only **operate automatically** if its credentials grant the cockpit permission to place, modify and cancel orders.

Detection strategies already exist per platform:

- **eToro**: token scopes (`202` for real-write, `203` for demo-write). Backend already infers `readonly` from the PnL response and rejected order responses (`detectEtoroReadonly`, `findLiveEtoroPositionForOrder`).
- **MT5**: `account_info.trade_allowed` flag from the bridge, plus EA permissions in MT5 itself (`AllowLiveTrading=1` in `bridge.ini`).
- **TradingView**: not applicable here — the strategy runs on TV, alerts are fired via webhook → out of scope for v1 of `Operate`.

### 2.2 Capability contract

The Operate page should treat each account through a single normalized capability struct:

```ts
interface OperateCapability {
  accountId: string;
  platform: 'etoro' | 'mt5';
  environment: 'demo' | 'real';
  readonly: boolean;             // verified
  tradeAllowed: boolean;          // platform reports trading is permitted
  bridgeReady?: boolean;          // mt5 only
  lastVerifiedAt: string;         // iso
  blockers: string[];             // human-readable reasons
}
```

The page never relies on cached "I think it's writable"; it re-verifies on session start and on a slow heartbeat (e.g. every 60 s) so that a token expiry, broker maintenance, or EA disconnect immediately stops new orders.

### 2.3 Lifecycle of a writable account

```
[Accounts page] →  add credentials  →  test connection  →  detect readonly
                                                              │
                                       readonly?  yes ──────► tag "Read-only" — Operate refuses
                                                              │
                                                              no
                                                              ▼
                                              [Operate] eligible to host an autonomous session
```

`Operate` must surface read-only accounts but render them disabled with a clear CTA (`"Open in Accounts to refresh token / scopes"`).

---

## 3. Data model — operate sessions

### 3.1 The `OperateSession` entity

A session is the runtime binding between an account, a strategy, an instrument set, and a mode. It is the single first-class object on this page.

```ts
type OperateMode = 'paper' | 'demo' | 'real';
type OperateStatus =
  | 'idle'        // configured, not started
  | 'starting'    // booting engine, subscribing to data
  | 'running'     // live, accepting signals
  | 'paused'      // engine alive but signals discarded
  | 'stopping'    // closing positions / unsubscribing
  | 'stopped'
  | 'error';

interface OperateSession {
  id: string;                       // ulid
  accountId: string;
  mode: OperateMode;
  strategy: {
    pineFile: string;               // e.g. "ArpaBox_Strategy.pine"
    transpiledHash: string;         // js artifact hash for traceability
    parameters: Record<string, unknown>;
  };
  instruments: string[];            // resolved per-platform symbols
  risk: {
    maxRiskPctPerTrade: number;     // e.g. 0.01
    maxOpenPositions: number;
    maxDailyLossPct: number;
    sessionWindowsUtc: Array<{ from: string; to: string; label: string }>;
  };
  status: OperateStatus;
  startedAt?: string;
  stoppedAt?: string;
  lastError?: { code: string; message: string; at: string };
  metrics: {                         // live snapshot
    signalsConsidered: number;
    signalsTaken: number;
    ordersSent: number;
    ordersRejected: number;
    realizedPnl: number;
    unrealizedPnl: number;
    drawdownFromPeak: number;
  };
  killSwitch: {
    enabled: boolean;
    closeOnStop: boolean;            // also flatten positions when stopping
    stopOnDailyLoss: boolean;
    stopOnReadWriteLost: boolean;    // automatic if capability flips to readonly
  };
}
```

### 3.2 Persistence

- Sessions live as JSON files under `logs/<platform>/<env>/operate/<accountId>/<sessionId>.json`.
- Each session keeps its own append-only event log (`events.jsonl`) — same schema as Tester runs, so the existing `TradeViewer` and `Report` pages can be reused without rework.
- A small index file (`logs/operate/index.json`) tracks "currently alive" sessions for cockpit restart recovery.

### 3.3 Cockpit restart behaviour

When the cockpit backend restarts:

1. Load `logs/operate/index.json`.
2. For each entry whose status was `running`, mark it `error: "cockpit restart while running"` and **do not** auto-resume.
3. The user must explicitly press `Resume` (paper/demo) or `Restart with confirmation` (real).

This is intentional: silent auto-resume of real money sessions is dangerous and breaks user trust.

---

## 4. UI / UX design

### 4.1 Layout overview

The page has three vertical zones:

```
┌──────────────────────────────────────────────────────────────────┐
│ Operate                                                           │
│ Subtitle: "Autonomous trading sessions — live, demo or paper."   │
│                                                          [+ New] │
├──────────────────────────────────────────────────────────────────┤
│  ZONE A — Active sessions (cards)                                │
│  Expanded card per running/paused session, sorted by status.     │
├──────────────────────────────────────────────────────────────────┤
│  ZONE B — Eligible accounts (compact list)                       │
│  Read-write accounts that have no session yet. Click → New.      │
├──────────────────────────────────────────────────────────────────┤
│  ZONE C — Recent stopped sessions (collapsible, last 10)         │
│  Quick replay / open report.                                     │
└──────────────────────────────────────────────────────────────────┘
```

The default view shows what is **alive right now**. Stopped sessions stay reachable but never compete visually with running ones.

### 4.2 The active session card

Each running session is one wide card:

```
┌────────────────────────────────────────────────────────────────────┐
│ ● RUNNING  · MetaTrader5 / Demo · login 106055837 · "GOLD playground"│
│ Strategy: ArpaBox_Strategy.pine v3                                  │
│ Instruments: XAUUSD, EURUSD                                         │
│                                                                     │
│  Equity   Unrealized   Realized today   DD from peak   Open trades │
│  10 245   +12.40       +35.10           -0.6%           2          │
│                                                                     │
│  Signals (today): 12 considered · 4 taken · 0 rejected             │
│  Last tick: 230 ms ago · Capability: read-write OK                 │
│                                                                     │
│  [ Pause ]  [ Flatten & Stop ]  [ Open Report ]  [ Edit Risk ]     │
└────────────────────────────────────────────────────────────────────┘
```

Important UI affordances:

- The status dot is the most prominent element; colour codes are: green (running), amber (paused), red (error), grey (stopping).
- `Real` sessions are visually distinct: a red top stripe + the word `REAL MONEY` in a small pill. Demo and paper get neutral styling.
- The action buttons follow a **safety gradient** left → right, destructive last (`Flatten & Stop`).
- Edits to risk while running are allowed for "soft" parameters (`maxOpenPositions`, `sessionWindowsUtc`, kill-switch toggles) but **not** for strategy file or risk-per-trade — those require a stop/restart cycle. The dialog states this explicitly.

### 4.3 The "New session" wizard

A single dialog with three slim steps. Defaults are pre-filled from the last session of the same account.

#### Step 1 — Account & mode

```
Account: [▼ select read-write account]
         (read-only accounts greyed out with reason)

Mode:    ( ) Paper   live data, simulated orders
         ( ) Demo    live data, demo broker orders
         (•) Real    live data, REAL MONEY  ⚠ requires double confirmation
```

Validation:

- Selecting `Real` while account env is `demo` → error.
- Selecting `Demo` while account env is `real` → error (we don't fake demo on real).
- Selecting `Real` when capability `tradeAllowed=false` → error with link "Open Accounts → fix scopes".

#### Step 2 — Strategy & instruments

```
Strategy: [▼ ArpaBox_Strategy.pine]   (lists files from scripts/pines/pine/)
Parameters: editable JSON, validated against pine inputs

Instruments: multi-select chip input pre-loaded with the platform's
             instruments.json. Symbols not tradable on this account
             are disabled with a tooltip ("Not in this account's broker list").
```

#### Step 3 — Risk & guards

```
Max risk per trade:     [ 1.00 ] %
Max open positions:     [ 3 ]
Max daily loss:         [ 3.00 ] %  → kill switch when breached
Session windows (UTC):  [✓] London 09:00–10:00
                        [✓] New York 15:30–16:30
                        [+ Add window]

Kill switches:
[✓] Stop if account becomes read-only mid-session
[✓] Flatten positions when I press Stop
[ ] Auto-resume after cockpit restart  (disabled for Real)
```

Confirm button label changes per mode:

- `Paper` → `Start session`
- `Demo`  → `Start demo session`
- `Real`  → `START REAL MONEY SESSION` and requires typing the account label, plus a second click on a re-rendered button (anti-mis-click pattern: button moves slightly after the first click).

### 4.4 Eligible-accounts strip

For each writable account without an active session:

```
[icon]  MT5 / demo · 106055837 · "Sandbox"      Equity: 10 000     [Start session →]
```

One-click jumps to the wizard with the account preselected. Read-only accounts also appear here but greyed, with `[Fix in Accounts]` instead of `[Start session]`.

### 4.5 Recent stopped sessions

Compact rows, one line each:

```
Stopped 14:32   MT5 demo · GOLD playground · 4 trades · +35.10   [Report] [Re-run]
Error   12:10   eToro real · "EUR scalper" · token expired       [Open Accounts]
```

`Re-run` opens the wizard pre-filled.

### 4.6 Empty state

If there are no eligible accounts at all:

```
No autonomous-capable accounts yet.
ArpaBox can only operate on accounts that grant write access.
[ Open Accounts → Add a read-write account ]
```

If there are eligible accounts but no sessions:

```
No active sessions.
Pick an account below to start one, or press "+ New session".
```

### 4.7 Page-level guards

Three persistent banners at the top, only shown when relevant:

- 🔒 `Real-money session active` — sticky red banner with `Pause All Real` quick action.
- ⚠ `Cockpit restart detected` — until the user acknowledges any orphaned session.
- 🔌 `MT5 bridge offline for account X` — auto-clears when bridge reports healthy.

---

## 5. Backend behaviour

### 5.1 New endpoints (sketch)

```
GET    /api/operate/sessions
POST   /api/operate/sessions                  → create + start
POST   /api/operate/sessions/:id/pause
POST   /api/operate/sessions/:id/resume
POST   /api/operate/sessions/:id/stop         body: { flatten: boolean }
PATCH  /api/operate/sessions/:id/risk         soft params only
GET    /api/operate/sessions/:id/events?since=…
GET    /api/operate/eligibility               → list of accounts + capability
```

### 5.2 Engine wiring

- Reuse `packages/core/src/strategy/*` engines untouched. They already produce signals from candle streams.
- Per session, create a `LiveCandleAggregator` that converts platform ticks (eToro polled PnL or MT5 WebSocket ticks) into closed candles at the strategy's timeframe.
- An `OrderRouter` per platform maps strategy signals → broker orders. In `paper` mode the router is replaced by an in-memory simulator that uses the same trailing-stop logic as the Tester.
- The session writes events to `events.jsonl` in the exact schema the Tester / Backtest already use, so `Logs` and `TradeViewer` pages render them with zero changes.

### 5.3 Concurrency rules

- One active session per `(accountId, mode)` pair. A second start request returns 409.
- The same account may NOT host both a `paper` and a `real` session simultaneously, because they would compete for the same data subscriptions and confuse the user. Allow only one session per account regardless of mode.
- Up to N total sessions process-wide, configurable (default 4) to bound memory.

### 5.4 Heartbeats

- Capability re-check every 60 s; on flip to read-only and `stopOnReadWriteLost=true`, auto-stop.
- Bridge / token health every 15 s; on three consecutive failures, transition to `error` state but keep retrying without sending orders.

### 5.5 Audit trail

Every state transition (`start`, `pause`, `risk-edit`, `flatten`, `kill-switch-trip`) is appended to the session's `events.jsonl` with `actor: 'user' | 'system'` so post-mortem reports can show who did what.

---

## 6. UX details that matter in practice

These are the small things that make autonomous trading software feel trustworthy.

### 6.1 Make "real" feel different

- Different colour, different copy, different confirmation friction. A user must never click `Start` on `Real` thinking it was `Demo`.
- The browser tab title becomes `● REAL · ArpaBox` while at least one real session runs.
- A small floating chip in the bottom-right of every cockpit page: `1 real session running` → click → jumps to `/operate`.

### 6.2 Always-visible "panic" actions

- Global `Pause All` and `Flatten All Real` are reachable from the page header at all times.
- `Flatten All Real` requires a typed confirmation but no second screen — speed matters when a user wants out.

### 6.3 Latency & freshness

- Each card shows tick age. > 5 s → the card dims a bit and a `STALE DATA` ribbon appears. Strategies should not act on stale ticks; the engine itself enforces this, but the UI surfaces it too.

### 6.4 Diff with Tester output

Operate sessions log events in the same shape as Tester runs. The `Open Report` action goes to `/logs/<platform>/<sessionId>/report` and works out of the box. This means:

- Zero duplicated reporting code.
- A demo session can be compared apples-to-apples with the backtest of the same strategy.
- `TradeViewer` works for live sessions too (with the live-tick overlay already planned in `MT5_BRIDGE_PENDING_PLAN.md` §1).

### 6.5 Soft-stop semantics

`Stop` defaults to "stop opening new trades; let existing ones reach SL/TP" (kind: `soft`). `Flatten & Stop` (kind: `hard`) is a separate, more dangerous button. This split prevents the very common mistake of accidentally crystallising losses when the user only wanted to disable new entries.

### 6.6 Observability

For each session expose three live charts in a side drawer (`Open Details`):

1. Equity curve (since session start).
2. Drawdown.
3. Signal-rate vs taken-rate (helps tune session windows).

These re-use the same lightweight chart utilities the Tester report already has.

---

## 7. Risks & open questions

### 7.1 Strategy hot-reload

If the user re-transpiles `ArpaBox_Strategy.pine` while a session is running with that strategy, what should happen?

- Option A: ignore — running session keeps the cached transpiled hash.
- Option B: flag the session as "strategy version drift" with a yellow chip, no auto-restart.
- Option C: auto-restart (rejected — too dangerous).

**Recommended: B.** Visible drift, manual decision.

### 7.2 Multi-account orchestration

Should a single strategy/session drive multiple accounts (e.g. mirror trading)?

- v1: **No.** One session = one account. Mirroring can be implemented later as a higher-level orchestrator that creates N sessions from one config.

### 7.3 Order de-duplication

If MT5 EA already has its own logic that places trades (`ArpaBox_Strategy.mq5` deployed), and the cockpit also runs an Operate session on the same account, orders will be doubled.

Mitigation:

- A flag in the account called `external_ea_active: boolean` set in `Accounts`.
- `Operate` refuses to start `demo`/`real` sessions on accounts with `external_ea_active=true` and explains why.

### 7.4 Token rotation (eToro)

Tokens expire. The session must catch 401 from the broker and:

- Pause the session, do not flatten, do not retry forever.
- Emit a clear error event and notify the user (cockpit toast + status banner).

### 7.5 Network partitions

If the cockpit loses internet:

- MT5 sessions: the EA on the broker side keeps managing existing positions if it has SL/TP set. We rely on broker-side SL/TP existing for any opened position — enforce this: an Operate session is only allowed if the strategy guarantees SL on every entry.
- eToro: same principle — every opened position must carry SL/TP at the broker, even if the cockpit goes dark.

This becomes a hard pre-flight check: strategies that don't set SL on entry are rejected at session start.

---

## 8. Phased implementation roadmap

> No code yet. Order proposed for when implementation begins.

**Phase 1 — Read-only skeleton**
- New `/operate` page with Zones A/B/C reading from `GET /api/operate/sessions` and `GET /api/operate/eligibility`.
- Backend returns empty list + true eligibility based on existing capability detection.
- Goal: navigation, layout, accent styling, empty states.

**Phase 2 — Paper mode**
- Implement `OperateSession` engine for `paper`, plumbed to MT5 ticks (already streamable) and a copy of the simulator's order matching.
- Wizard wires up. Active session card renders live metrics.
- Reuse Tester report on stop.

**Phase 3 — Demo mode**
- Replace simulator with real `OrderRouter` for MT5 demo and eToro demo.
- Add capability re-check heartbeat + read-write loss kill-switch.

**Phase 4 — Real mode**
- Add real-money guards (typed confirmation, anti-mis-click, red banners, browser tab title).
- Add `Pause All` / `Flatten All Real`.
- Cockpit-restart recovery (mark orphans `error`, never auto-resume real).

**Phase 5 — Polish**
- Side drawer with equity / DD / signal-rate charts.
- Strategy version drift indicator.
- External-EA conflict detection.

Each phase produces a usable page; nothing is hidden behind a feature flag.

---

## 9. Decision log (to be filled while implementing)

- [ ] Confirm session storage path layout under `logs/`.
- [ ] Confirm WebSocket vs SSE for `events?since=` streaming.
- [ ] Confirm whether eToro `paper` mode should poll PnL or use a separate price feed.
- [ ] Confirm copy/wording for the Real-mode confirmation modal.
- [ ] Confirm whether `Auto-resume after cockpit restart` should exist for `demo` (currently allowed) or not.

---

*End of design document — no code touched.*
