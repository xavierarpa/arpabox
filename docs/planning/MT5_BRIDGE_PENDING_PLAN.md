# MT5 Bridge EA â€” Pending TODOs analysis & action plan

> Date: 2026-04-26
> Scope: the three open items under `## MT5 Bridge EA` in [TODO.md](../../TODO.md):
> 1. Trade Viewer live ticks integration
> 2. MT5 portable auto-login dialog popup
> 3. Cockpit startup hang follow-up â€” Phase D (credentials validation + ini hardening)

This document is **analysis-only** for items 1 and 2, plus a concrete plan for item 3. No code is touched here.

---

## 1. Trade Viewer live ticks integration

### 1.1 Current state

- `TradeViewerComponent` ([cockpit/frontend/src/app/pages/logs/trade-viewer/trade-viewer.component.ts](../../cockpit/frontend/src/app/pages/logs/trade-viewer/trade-viewer.component.ts)) is **backtest-only**:
  - Route is `/logs/:platform/:runId/...`. Inputs come from `getBacktestSymbols`, `getBacktestTrades`, `getTradeViewerData` (candles + pine artifacts saved on disk).
  - There is no `accountId` in the route, no MT5 binding, no WebSocket subscription, no live tick consumer.
- The infrastructure for live ticks is already in place:
  - Backend WS proxy: `cockpit/backend/src/api/mt5-stream.ts` exposes `/api/mt5/accounts/:accountId/stream` and forwards to the EA's `/ws`.
  - Frontend client: [`Mt5StreamService`](../../cockpit/frontend/src/app/core/mt5-stream.service.ts) with `acquire()`, `release()`, `setSubscriptions()`, `tickFor(accountId, symbol)`. Ref-counted, auto-reconnect, signal-based. Ready to consume.
  - `MT5Tick` payload: `{ symbol, bid, ask, last, volume, time, time_msc, receivedAt }`.
- Chart rendering uses `lightweight-charts` via `ChartManager` ([services/chart-manager.ts](../../cockpit/frontend/src/app/pages/logs/trade-viewer/services/chart-manager.ts)). It supports `addCandlestickSeries`, `setData`, primitives, price lines (`priceLineRefs` array already there). No tick/last-bar update API exposed yet.

### 1.2 What "live ticks integration" means

User-facing goal: when a Trade Viewer session is bound to an MT5 account, **overlay the current bid/ask** on the active candle so the chart reflects the live market. Concrete sub-features:

- A horizontal "current price" line on the chart (bid by default, ask optional, midpoint accepted), updated in real time.
- The right-edge of the chart should advance the active candle's close (and update high/low) as ticks arrive â€” i.e. update the last bar in place.
- A small "live" badge near the OHLC legend showing latency (`Date.now() - tick.receivedAt` is wrong; use `Date.now() - tick.time*1000`).
- Disconnect cleanly on `ngOnDestroy` and on symbol/account change.

### 1.3 Open design questions

These need a decision before implementation:

- **How is the account chosen?** Trade Viewer's URL today carries `:platform/:runId`. Options:
  1. Add an explicit account picker in the topbar (one MT5 account from the list of enabled MT5 accounts).
  2. Auto-bind only when `platform === 'mt5'` and `runId` corresponds to an account-tied logset (requires backend mapping).
  3. Optional `?accountId=` query param + UI toggle "Connect live".
  Recommended: **option 3** â€” explicit, opt-in, no surprise WS connections in pure-backtest views.
- **Symbol mapping**: backtest symbols like `XAUUSD` should map 1:1 to MT5 symbols. eToro symbols (`xauusd`, etc.) wouldn't. Live overlay should be **disabled** for non-MT5 platforms.
- **Time scale alignment**: backtest candles are historical and finished. Live ticks may stream in for a symbol whose latest backtest candle is from days ago. The overlay must NOT extend the candle series; just draw a price line at the current bid (and optionally an "as-of" timestamp).

### 1.4 Action plan â€” Trade Viewer live ticks

**Phase TV-1 â€” Minimal price line overlay** *(small, high-value)*
1. Add a `liveAccountId = signal<string | null>(null)` and a topbar control `Connect Live â–¼` that shows enabled MT5 accounts (re-using `ApiService.getAccounts()`).
2. When set & `platform() === 'mt5'`:
   - `Mt5StreamService.acquire(accountId)`.
   - `setSubscriptions(accountId, [selectedSymbol])` (re-issued on `onSymbolChange`).
   - Subscribe an `effect(() => â€¦)` on `tickFor(accountId, sym)` that calls a new `ChartManager.setLivePriceLine(bid, ask)` method.
3. `ChartManager.setLivePriceLine`:
   - Call `candleSeries.createPriceLine({ price: bid, color: '#22c55e', lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: 'BID' })`.
   - Cache the ref; on next tick `applyOptions({ price: bid })`. Same for ASK in red.
   - Cleanup on `destroy()` and on account/symbol change.
4. `ngOnDestroy` releases the stream.

**Phase TV-2 â€” Latency indicator + visual polish**
5. Add a small `<span class="live-badge">LIVE Â· 120ms</span>` in the topbar bound to a computed signal that reads `tickFor` and recomputes every animation frame (or every second for staleness).
6. Show "stale" state if no tick arrived in last 5s.

**Phase TV-3 â€” Update last bar in place** *(optional, deeper change)*
7. `ChartManager.updateLastBarFromTick(bid)` â†’ use `candleSeries.update({ time: lastBarTime, open, high: max(high, bid), low: min(low, bid), close: bid })`. Only valid if the latest backtest candle's time is "today" within the bar's interval; otherwise skip (per Â§1.3).

**Verification**
- Open Trade Viewer for an MT5 backtest, click "Connect Live", select active account â†’ see green BID/red ASK price lines moving in <1 s.
- Switch symbol â†’ subs reconcile (old removed, new added) without reload.
- Closing the page or navigating away closes the WS (network panel).

---

## 2. MT5 portable auto-login dialog popup

### 2.1 Current state

- Template: [scripts/platforms/metatrader5/bridge/templates/bridge.ini.template](../../scripts/platforms/metatrader5/bridge/templates/bridge.ini.template):
  ```ini
  [Common]
  Login={{LOGIN}}
  Password={{PASSWORD}}
  Server={{SERVER}}
  ProxyEnable=0

  [Experts]
  AllowLiveTrading=1
  AllowDllImport=1
  Enabled=1

  [StartUp]
  Expert=ArpaBox\ArpaBox_Bridge
  ExpertParameters=bridge.set
  Symbol={{SYMBOL}}
  Period={{PERIOD}}
  ```
- Generator: [`generateIniFile`](../../cockpit/backend/src/mt5/terminal-config.ts) substitutes the four placeholders and writes the file.
- Launch command (from `terminal-manager.ts`):
  ```
  terminal64.exe /portable /config:<portable>/config/bridge.ini
  ```
- Observation (from the user-provided screenshot): the **Login dialog opens** with `Login=106055837` and `Server=MetaQuotes-Demo` pre-filled, but **Password is empty** and "Save password" unchecked â†’ MT5 waits for the user.

### 2.2 Diagnosis

The MT5 documented behaviour for an auto-login `.ini` is:
- Section `[Login]` (yes, `[Login]` not `[Common]`) with `Login=`, `Password=`, `Server=`.
- The pair must be passed via `/config:` at startup to a **fresh** profile, otherwise the saved profile takes precedence and the password is read from `accounts.dat` (encrypted, not from `.ini`).

Two likely problems combine here:

- **Wrong section name**: `[Common]` is for common terminal options. MT5's `/config:` auto-login expects `[Login]`. With `[Common]` the login is filled (probably as a side-effect of the last-used credentials lookup) but the password is **never read from the .ini**.
- **Password persistence**: even with `[Login]`, MT5 only auto-fills password when the profile already has it cached *or* when the .ini is newer than the saved profile. We're cloning a known-good MT5 data dir (`bases/`, `config/`, `MQL5/`, â€¦) which **brings the previous user's `accounts.dat`** with it â€” that file may override our `.ini`.
- **AutoConfiguration**: a value of `AutoConfiguration=true` in the `[Common]` block makes MT5 ignore manual login config entirely; we should set it to `false` explicitly.

### 2.3 Symptoms in production

- Each restart of cockpit after MT5 was closed â†’ portable provisioned â†’ terminal opens â†’ **Login modal blocks the EA** â†’ `waitForHealth` times out â†’ the account stays `unhealthy` until the user manually types the password.
- This is what triggered the cockpit startup hang we already partially fixed (Phase A/B/C).

### 2.4 Action plan â€” MT5 auto-login

**Phase Auto-Login-1 â€” Fix the .ini layout**
1. Update [bridge.ini.template](../../scripts/platforms/metatrader5/bridge/templates/bridge.ini.template) to:
   ```ini
   [Common]
   ProxyEnable=0
   AutoConfiguration=false
   CertInstall=false

   [Login]
   Login={{LOGIN}}
   Password={{PASSWORD}}
   Server={{SERVER}}
   KeepPrivate=1

   [Experts]
   AllowLiveTrading=1
   AllowDllImport=1
   Enabled=1

   [StartUp]
   Expert=ArpaBox\ArpaBox_Bridge
   ExpertParameters=bridge.set
   Symbol={{SYMBOL}}
   Period={{PERIOD}}
   ```
2. Verify `account.password` is non-empty before substituting. If empty â†’ fail the provision phase loudly **before** even copying terminal64.exe (already partially in place at `auto-connect.ts`; reinforce in `generateIniFile`).

**Phase Auto-Login-2 â€” Avoid stale credential cache**
3. In `setupPortableDir` in [terminal-manager.ts](../../cockpit/backend/src/mt5/terminal-manager.ts), after cloning the source data dir, **delete** `bases/` and any `config/accounts.dat` or `config/terminal.dat` that could override the .ini. The clone should keep `Profiles/`, `MQL5/`, `Templates/` only.
4. Add a tiny `tools/log` line on first launch telling the user "Portable provisioned with login=â€¦ server=â€¦" so we have proof in the cockpit Logs.

**Phase Auto-Login-3 â€” Surface auth failures in the UI**
5. The EA emits a heartbeat with the actual logged-in account (`HealthResponse.login`). If after `waitForHealth` we see `login !== expected` or no health at all, set the account `bridgeState` to `'auth-failed'` and pass a human message:
   - "Login dialog still open in MT5 â€” wrong password or server name?"
6. Frontend: render this state in the Accounts list as a red badge with tooltip + a "Open MT5 to fix" button (calls a new `accounts/:id/show-mt5` endpoint that just brings the portable window to front via `powershell.exe -Command "(New-Object -ComObject Wscript.Shell).AppActivate(...)" `, async).

**Verification**
- Delete the portable for one account, restart cockpit â†’ MT5 starts, no Login dialog appears, EA reports `login=expected` within 20 s.
- Set wrong password in `arpabox.credentials.toml` â†’ cockpit Accounts shows red `auth-failed` with the dialog message, no infinite spinner anywhere.

---

## 3. Cockpit startup hang â€” Phase D (credentials validation + ini hardening)

This is the unfinished tail of [docs/planning/done/COCKPIT_BACKEND_HANG_ON_STARTUP.md](done/COCKPIT_BACKEND_HANG_ON_STARTUP.md). Phases A/B/C are merged. Phase D requires:

### 3.1 Current state

- Password presence check exists in [auto-connect.ts](../../cockpit/backend/src/mt5/auto-connect.ts) (returns `failed` if `!password`).
- BUT validation today is just "string is not empty". No length / format / non-mask check. If the credentials file holds the redacted mask `â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢` (because someone copy-pasted a sanitized response), provisioning would proceed and silently fail.
- The .ini issue from Â§2 is the actual reason auto-provisioning still leaves zombies.

### 3.2 Action plan â€” Phase D

**D-1 â€” Strict pre-flight validation** (`auto-connect.ts` and/or `auto-register.ts`)
1. Reject password if it equals the mask (`â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢`), is shorter than 4 chars, or contains the literal placeholder `{{PASSWORD}}`.
2. Reject login if `< 1000` (MT5 logins are 6+ digits) or non-numeric.
3. Reject server if empty or not in form `Broker-Type` (regex `^[A-Za-z0-9._-]+$`, length 3..64).
4. On any rejection: do **not** create the portable directory; return `failed` with the specific reason.

**D-2 â€” Ini hardening** *(merge with Â§2.4 Auto-Login-1)*
5. Apply the `[Login]`/`AutoConfiguration=false`/`KeepPrivate=1` template fix.
6. Strip stale credential cache files in `setupPortableDir`.

**D-3 â€” Surface in the cockpit**
7. Account create / update endpoint already returns a `bridge: { ok, detail }` field. Make sure the frontend Accounts page shows `detail` as a tooltip on the bridge state badge (it currently only shows colour). Even before the EA is up, the user should see "Provisioningâ€¦" â†’ "Auth failed: â€¦" not a generic "offline".

**Verification**
- All credentials validation paths covered by a small unit test in `cockpit/backend/src/mt5/__tests__/validation.test.ts` (if a test runner exists; otherwise run by hand with a TS scratch file).
- Manual: temporarily blank the password in `arpabox.credentials.toml`, restart cockpit â†’ no portable launched, Account row shows red badge "Password missing" within 1 s.

---

## 4. Suggested execution order

1. **Auto-Login-1, Auto-Login-2** (template + cache cleanup) â†’ eliminates the visible MT5 dialog and unblocks the auto-connect path. Highest-value, smallest risk.
2. **D-1** strict validation â†’ cheap defence in depth, catches misconfigured credentials before MT5 even starts.
3. **D-3 / Auto-Login-3** UI surfacing â†’ users get fast feedback instead of guessing.
4. **TV-1** Trade Viewer live price line (opt-in via toggle) â†’ ships the requested feature on top of the now-stable EA.
5. **TV-2 + TV-3** polish (latency badge, update-in-place last bar) â†’ only after TV-1 is in use.

## 5. Out of scope (parking)

- Replacing the portable cloning strategy with a fresh-from-MT5-install bootstrap (would solve Â§2 differently but is a much larger change).
- Multi-symbol live overlay in Trade Viewer (single active symbol is fine for v1).
- Sharing the live MT5 stream with the Dashboard page â€” already partially done elsewhere; not in this plan.
