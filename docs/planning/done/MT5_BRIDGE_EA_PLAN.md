# MT5 Bridge EA — Implementation Plan

## Context

### What exists today

| Component | Location | Status |
|---|---|---|
| Python bridge (FastAPI) | `legacy/metatrader5/bridge/` | Working, single-session with sequential `mt5.login()` per account — **race condition bug** |
| TS bridge client | `packages/metatrader5/src/lib/mt5-bridge.ts` | HTTP client to Python bridge on port 8510 |
| Cockpit backend | `cockpit/backend/src/api/accounts.ts` | Calls `mt5Login()` before each account query (no mutex) |
| ArpaBox trading EA | `MQL5/Experts/ArpaBox/ArpaBox_EA_v1.mq5` | Strategy EA (box/bubble engine) — NOT a bridge |
| MT5 terminal | `C:\Program Files\MetaTrader 5` | Single install, data at `D0E8209F77C8CF37AD8BF550E51FF075` |
| MetaEditor64 | `C:\Program Files\MetaTrader 5\MetaEditor64.exe` | Available for CLI compilation |
| MQL5 includes | `MQL5/Include/` | Has `Trade/`, `WinAPI/` — missing `JAson.mqh` |
| Terminal config | `common.ini` | `Enabled=0`, `AllowDllImport=0` — EAs currently disabled |

### What we're building

A **self-contained MQL5 Expert Advisor** (`ArpaBox_Bridge.mq5`) that embeds an HTTP server inside each MT5 terminal. Combined with a **terminal manager** in TypeScript that auto-provisions, configures, and launches MT5 terminal instances — one per account.

### Why

1. **Eliminate Python dependency** — everything stays in MQL5 + TypeScript
2. **True simultaneous multi-account** — N terminals running in parallel, no login switching
3. **No race conditions** — each terminal owns exactly one account
4. **WebSocket streaming** (future) — real-time prices, order events to cockpit
5. **Full automation** — adding an account in the cockpit auto-provisions everything

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        Cockpit Backend (Hono, port 8000)        │
│                                                                 │
│  accounts.ts                                                    │
│    ├─ GET /:id/info ──────► TerminalManager.getUrl(accountId)   │
│    │                           │                                │
│    │              ┌────────────┼────────────┐                   │
│    │              ▼            ▼            ▼                    │
│    │         :8890         :8891        :8892                   │
│    │      ┌────────┐   ┌────────┐   ┌────────┐                 │
│    │      │ MT5    │   │ MT5    │   │ MT5    │                  │
│    │      │Terminal│   │Terminal│   │Terminal│                   │
│    │      │  #1    │   │  #2   │   │  #3    │                  │
│    │      │        │   │        │   │        │                  │
│    │      │ Bridge │   │ Bridge │   │ Bridge │                  │
│    │      │  EA    │   │  EA    │   │  EA    │                  │
│    │      │:8890   │   │:8891   │   │:8892   │                  │
│    │      └────────┘   └────────┘   └────────┘                  │
│    │      MetaQuotes    FTMO-Demo   Future-Acct                 │
│    │      -Demo                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Port allocation

- Base port: `8890`
- Each account gets: `8890 + index` (index is derived from account order or stored in config)
- Stored in `arpabox.toml` per account: `bridge_port = 8890`

### Key principle

> **Zero manual steps.** When a user adds an MT5 account via the cockpit UI, the backend provisions a terminal instance, deploys the EA, compiles it, generates the config, and starts the terminal. The cockpit shows a "provisioning..." status, then flips to "connected" when the EA's HTTP endpoint responds.

---

## Phase 1: Bridge EA (MQL5)

### File: `scripts/platforms/metatrader5/bridge/mql5/ArpaBox_Bridge.mq5`

A new EA, separate from the trading strategy EA. Its only job is to serve HTTP requests.

### Input parameters

```mql5
input int    InpHttpPort    = 8890;       // HTTP server port
input string InpAuthToken   = "";         // Auth token (shared secret)
input int    InpTimerMs     = 50;         // Timer interval (ms)
```

### API endpoints to implement

| Method | Path | Description | Priority |
|--------|------|-------------|----------|
| `GET` | `/api/health` | Returns `{"ok":true,"login":123,"server":"..."}` | P0 |
| `GET` | `/api/account-info` | Balance, equity, margin, currency, leverage, trade_allowed | P0 |
| `GET` | `/api/positions` | Open positions (ticket, symbol, type, volume, prices, SL/TP, profit, swap) | P0 |
| `GET` | `/api/orders` | Pending orders (ticket, symbol, type, volumes, prices, SL/TP) | P0 |
| `GET` | `/api/history/deals?from=X&to=Y` | Deal history | P1 |
| `GET` | `/api/history/orders?from=X&to=Y` | Order history | P1 |
| `GET` | `/api/symbol-info?symbol=X` | Symbol details (point, digits, trade sizes) | P1 |
| `GET` | `/api/tick?symbol=X` | Latest bid/ask | P1 |
| `POST` | `/api/order-send` | Place/modify/close trade (JSON body) | P2 |
| `WS` | `/ws` | WebSocket for price/order streaming | P3 (future) |

### Authentication

Every request must include header `X-Auth-Token: <token>`. The EA compares against `InpAuthToken`. If empty, no auth (dev mode only).

### Dependencies (include files)

| File | Source | Purpose |
|------|--------|---------|
| `JAson.mqh` | MQL5 community (public domain) | JSON serialization |
| `socketlib.mqh` | From mobjoy0/mt5-bridge (MIT) | Winsock wrapper |
| `HttpLib.mqh` | From mobjoy0/mt5-bridge (MIT), modified | HTTP request/response parsing |

We will **vendor** these into `scripts/platforms/metatrader5/bridge/mql5/include/` and modify as needed. We don't use mobjoy0's EA — we write our own. We take only the socket/HTTP utilities.

### What we DON'T take from mobjoy0

- Their EA (we write ours, simpler)
- Their Node.js proxy (we don't need it — backend talks directly to EA)
- Their WebSocket implementation (future phase)
- Their Data/tracking system (we build our own if needed)

### Compilation

```powershell
& "C:\Program Files\MetaTrader 5\MetaEditor64.exe" /compile:"path\to\ArpaBox_Bridge.mq5" /include:"path\to\include" /log
```

MetaEditor64 supports command-line compilation. Output: `ArpaBox_Bridge.ex5` in the same directory.

---

## Phase 2: Terminal Manager (TypeScript)

### File: `cockpit/backend/src/mt5/terminal-manager.ts`

A singleton service that manages MT5 terminal instances.

### Responsibilities

1. **Provision** — Create a portable terminal instance for an account
2. **Deploy** — Copy EA source + includes, compile via MetaEditor64
3. **Configure** — Generate `bridge.ini` with login/password/server/EA auto-start
4. **Launch** — Start `terminal64.exe /portable /config:bridge.ini`
5. **Monitor** — Health-check each EA's HTTP endpoint periodically
6. **Teardown** — Stop terminal process when account is removed

### Terminal instance layout

Each account gets a folder under a managed directory:

```
C:\ArpaBox\terminals\
  <account_id>\                          # e.g. c5c370ab/
    terminal64.exe                       # Symlink or copy from base install
    (+ DLLs copied from base install)
    config\
      bridge.ini                         # Auto-generated config
    MQL5\
      Experts\ArpaBox\
        ArpaBox_Bridge.mq5              # Source (symlink to repo)
        ArpaBox_Bridge.ex5              # Compiled binary
      Include\
        ArpaBox\                        # Our include files
          JAson.mqh
          socketlib.mqh
          HttpLib.mqh
    Logs\                               # Terminal logs (auto-created)
    tester\                             # (auto-created)
    bases\                              # (auto-created, price history)
```

### How provisioning works

```
provisionTerminal(accountId, credentials) {
  1. Create folder: C:\ArpaBox\terminals\<accountId>\
  2. Copy terminal64.exe + required DLLs from base install
     (Base: "C:\Program Files\MetaTrader 5")
     Files to copy: terminal64.exe, metatester64.exe (optional),
     + all *.dll from base directory
  3. Create MQL5\Experts\ArpaBox\ and MQL5\Include\ArpaBox\
  4. Copy (or symlink) EA source from repo:
     scripts/platforms/metatrader5/bridge/mql5/*.mq5 → MQL5/Experts/ArpaBox/
     scripts/platforms/metatrader5/bridge/mql5/include/*.mqh → MQL5/Include/ArpaBox/
  5. Compile EA:
     MetaEditor64.exe /compile:"...\ArpaBox_Bridge.mq5" /include:"...\Include" /log
  6. Check compilation log for errors
  7. Generate bridge.ini (see below)
  8. Save port mapping to arpabox.toml: bridge_port = 889X
}
```

### Generated `bridge.ini`

```ini
[Common]
Login=106055837
Password=<password>
Server=MetaQuotes-Demo
KeepPrivate=1
ProxyEnable=0
CertInstall=0
NewsEnable=0

[Charts]
MaxBars=1000
ProfileLast=Default

[Experts]
AllowLiveTrading=1
AllowDllImport=1
Enabled=1
Account=0
Profile=0

[StartUp]
Expert=ArpaBox\ArpaBox_Bridge
ExpertParameters=bridge.set
Symbol=XAUUSD
Period=H1
```

### The `.set` file (EA parameters)

```ini
; bridge.set — placed in MQL5\Presets\
InpHttpPort=8890
InpAuthToken=<generated-uuid>
InpTimerMs=50
```

### Terminal launch

```powershell
Start-Process "C:\ArpaBox\terminals\<id>\terminal64.exe" -ArgumentList "/portable","/config:config\bridge.ini"
```

The terminal:
1. Starts in portable mode (data stored in its own folder)
2. Reads `bridge.ini` — auto-logs into the specified account
3. Opens a chart (XAUUSD H1) with the Bridge EA attached
4. EA starts → opens HTTP server on configured port
5. Backend polls `/api/health` until it responds

### Process management

- Store `PID` per account in memory (and optionally in `arpabox.toml`)
- On backend startup: check which terminals are already running (by port health check)
- On backend shutdown: optionally leave terminals running (they're independent)
- Health check every 30s: if EA doesn't respond, log warning
- If terminal crashes: auto-restart with same config

### Required files to copy from base MT5 install

Need to determine the minimal file set. At minimum:
- `terminal64.exe`
- All `.dll` files in the install directory
- The `metatester64.exe` may not be needed

This list needs to be verified empirically. The terminal may also need:
- `MQL5\Libraries\` standard libraries
- `MQL5\Include\` standard includes (for EA compilation inside the instance)

**Alternative approach**: Instead of copying files, use Windows **symbolic links** (mklink /J) to share the base install's read-only files. Only the data folder needs to be separate.

> **TODO**: Test whether a portable instance with symlinked base files works. If not, we'll need full copies (~200-400MB per instance).

---

## Phase 3: Backend Integration

### Changes to `cockpit/backend/src/api/accounts.ts`

#### New: TerminalManager import

```typescript
import { terminalManager } from '../mt5/terminal-manager.js';
```

#### Modified: MT5 `/info` endpoint

**Before** (current — sequential login):
```typescript
await mt5Login(creds);           // Switches the single Python bridge session
const [accountInfo, positions, orders] = await Promise.all([
  mt5BridgeCall('/api/account-info'),
  mt5BridgeCall('/api/positions'),
  mt5BridgeCall('/api/orders'),
]);
```

**After** (new — direct per-account):
```typescript
const url = terminalManager.getUrl(id);   // e.g. "http://localhost:8891"
const token = terminalManager.getToken(id);
const headers = { 'X-Auth-Token': token };
const [accountInfo, positions, orders] = await Promise.all([
  fetch(`${url}/api/account-info`, { headers }),
  fetch(`${url}/api/positions`, { headers }),
  fetch(`${url}/api/orders`, { headers }),
]);
```

No more `mt5Login()`. No more race conditions. All accounts queryable in parallel.

#### New: Terminal management endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/mt5/provision/:id` | Provision terminal for account (called on account create) |
| `DELETE` | `/api/mt5/provision/:id` | Tear down terminal for account |
| `GET` | `/api/mt5/status` | Status of all terminal instances |
| `POST` | `/api/mt5/restart/:id` | Restart a terminal |

#### Automatic provisioning on account create

When `POST /api/accounts` creates an MT5 account, the backend:
1. Saves account to `arpabox.toml` (as today)
2. Calls `terminalManager.provision(id, credentials)` 
3. Returns `201` with `{ id, ..., bridge: { status: 'provisioning', port: 889X } }`
4. Frontend polls status until `connected`

#### Backward compatibility: Python bridge as fallback

If the terminal manager fails or isn't configured, fall back to the legacy Python bridge:
```typescript
const url = terminalManager.getUrl(id) ?? `${MT5_BRIDGE_URL}`;
// If using legacy bridge, do mt5Login first
if (!terminalManager.has(id)) {
  await mt5Login(creds);
}
```

This keeps Option A working until Option B is proven stable.

---

## Phase 4: Cockpit UI

### Account list changes

- MT5 accounts show a **terminal status badge**: `🟢 Connected`, `🟡 Starting`, `🔴 Offline`
- Status comes from `GET /api/mt5/status` (polled every 30s)

### Account creation wizard

When creating an MT5 account:
1. User enters label, login, password, server (same as today)
2. On save → backend provisions terminal automatically
3. Dialog shows progress: "Deploying EA..." → "Compiling..." → "Starting terminal..." → "Connected!"
4. If provisioning fails → show error + retry button

### Account detail page

- Terminal info section: port, PID, uptime, last health check
- "Restart Terminal" button
- "View Logs" button (reads terminal log)

---

## Phase 5: WebSocket Streaming (implemented for ticks)

### EA side (`/ws` endpoint)

Files:
- `scripts/platforms/metatrader5/bridge/mql5/include/ArpaBox/WebSocket.mqh` — RFC 6455 handshake + frame codec (server-side, text frames). Uses MQL5 `CryptEncode` for SHA-1 + Base64.
- `scripts/platforms/metatrader5/bridge/mql5/include/ArpaBox/BridgeStream.mqh` — per-client subscription state and tick fanout helpers.
- `scripts/platforms/metatrader5/bridge/mql5/ArpaBox_Bridge.mq5` — detects the `Upgrade: websocket` request on `/ws`, promotes the socket to a long-lived WS client, and runs `ProcessWsClients()` on each timer tick to drain inbound frames and broadcast new ticks.

Auth: header `X-Auth-Token` is checked; falls back to `?token=` query param because browsers cannot set custom headers on `new WebSocket()`. The cockpit proxy (next section) is the only client expected to talk to the EA, so the query-param path is mostly for diagnostics.

Wire protocol (text frames, JSON):

```
client → server
  {"action":"subscribe","symbols":["XAUUSD","EURUSD"]}
  {"action":"unsubscribe","symbols":["EURUSD"]}
  {"action":"ping"}

server → client
  {"type":"hello","login":12345678}
  {"type":"ack","action":"subscribe","subs":",XAUUSD,"}
  {"type":"tick","symbol":"XAUUSD","bid":...,"ask":...,"last":...,
   "volume":...,"time":...,"time_msc":...}
  {"type":"pong"}
```

Tick dedup is global per symbol (a single `time_msc` cache shared across clients). Newly-subscribed symbols seed the cache and skip the first observed tick to avoid replaying a stale value on connect.

### Backend proxy

- `cockpit/backend/src/api/mt5-stream.ts` — registers `GET /api/mt5/accounts/:accountId/stream` as a WebSocket route via `@hono/node-ws`. On open, it looks up the per-account `TerminalInstance` (`port`, `authToken`) and opens an upstream `ws://127.0.0.1:<port>/ws` connection with `X-Auth-Token`, then bidirectionally pipes text frames.
- `cockpit/backend/src/index.ts` — wires `createNodeWebSocket({ app })` and `injectWebSocket(server)` into the existing Hono server.

### Frontend (TODO)

Not yet wired in the UI; tracked in `TODO.md`. A consumer can connect with:

```ts
const ws = new WebSocket(`/api/mt5/accounts/${accountId}/stream`);
ws.onmessage = (e) => handle(JSON.parse(e.data));
ws.onopen = () => ws.send(JSON.stringify({ action: 'subscribe', symbols: ['XAUUSD'] }));
```

---

## Automation Summary

### What the user does manually

| Action | Manual? | Details |
|--------|---------|---------|
| Install MT5 once | ✅ Yes | One-time: download from MetaQuotes, install to `C:\Program Files\MetaTrader 5` |
| Add account in cockpit | ✅ Yes | Enter login/password/server in the UI |
| Everything else | ❌ No | Auto-provisioned, auto-compiled, auto-started, auto-connected |

### What the system automates

1. ✅ Creates portable terminal folder
2. ✅ Copies terminal files (or creates symlinks)
3. ✅ Deploys EA source + includes
4. ✅ Compiles EA via MetaEditor64 CLI
5. ✅ Generates config .ini + .set files with correct port, login, auth token
6. ✅ Starts terminal process
7. ✅ Waits for EA health check to pass
8. ✅ Routes API calls to the correct port per account
9. ✅ Monitors health, auto-restarts on crash
10. ✅ Tears down on account delete

### Edge cases

| Scenario | Behavior |
|----------|----------|
| MT5 not installed | Backend logs error, falls back to Python bridge if available |
| MetaEditor64 not found | Cannot compile EA — error shown in cockpit |
| Compilation fails | Show MQL5 compiler errors in cockpit, allow retry |
| Terminal won't start | Retry 3 times, then mark as failed |
| Port conflict | Skip that port, try next available |
| Account password wrong | EA starts but terminal fails login — health check returns login error |
| Terminal crashes | Auto-restart with same config (detected by health check failure) |
| Backend restarts | Re-discover running terminals by scanning ports 8890-889X |
| Disk space | Each portable instance ~200-400MB — warn if <2GB free |

---

## File Structure (New Files)

```
scripts/platforms/metatrader5/bridge/
  mql5/
    ArpaBox_Bridge.mq5                  # Bridge EA (HTTP server)
    include/
      ArpaBox/
        JAson.mqh                       # JSON library (vendored from MQL5 community)
        SocketLib.mqh                   # Winsock wrappers (inspired by mobjoy0, rewritten)
        HttpLib.mqh                     # HTTP request/response parsing
        BridgeEndpoints.mqh             # Route handlers (account, positions, orders, etc.)
  templates/
    bridge.ini.template                 # Config template (Login/Password/Server placeholders)
    bridge.set.template                 # EA parameters template (Port/Token placeholders)

cockpit/backend/src/
  mt5/
    terminal-manager.ts                 # Core: provision, deploy, compile, launch, monitor
    terminal-config.ts                  # Config .ini and .set file generation
    terminal-health.ts                  # Health check polling loop
    types.ts                            # TerminalInstance, TerminalStatus types

cockpit/frontend/src/app/
  pages/accounts/
    (existing files — minor UI changes for terminal status)
```

---

## Implementation Order

### Step 1: Bridge EA (MQL5) — The core
1. Vendor `JAson.mqh` into repo
2. Write `SocketLib.mqh` — minimal Winsock wrapper (from mobjoy0 reference, simplified)
3. Write `HttpLib.mqh` — HTTP request parsing + response writing
4. Write `BridgeEndpoints.mqh` — route handlers for P0 endpoints
5. Write `ArpaBox_Bridge.mq5` — main EA: OnInit, OnDeinit, OnTimer
6. Test: manually compile and attach to chart, verify `/api/health` responds

### Step 2: CLI compilation test
1. Test `MetaEditor64.exe /compile` from command line
2. Verify it works with our include paths
3. Document the exact command

### Step 3: Terminal Manager (TypeScript)
1. Implement `terminal-manager.ts` — provisioning, config generation, process launch
2. Implement `terminal-health.ts` — periodic health checks
3. Test: provision one account, verify terminal starts and EA responds

### Step 4: Backend integration
1. Add `terminalManager` to backend startup
2. Modify `/:id/info` to route through terminal manager
3. Add `/api/mt5/provision`, `/api/mt5/status` endpoints
4. Keep Python bridge as fallback
5. Test: both accounts visible in cockpit, queried in parallel

### Step 5: Auto-provision on account create
1. Hook `POST /api/accounts` to trigger provisioning for MT5
2. Frontend shows provisioning progress
3. Test: create account in UI → terminal auto-starts → data appears

### Step 6: Polish
1. Auto-restart on crash
2. Clean teardown on account delete
3. Backend startup: re-discover running terminals
4. Error messages and logging

---

## Open Questions (To Verify Empirically)

1. **Minimal file set for portable copy**: Can we symlink the base install, or do we need a full copy? Test by creating a minimal portable folder with just `terminal64.exe` + DLLs.

2. **MetaEditor64 CLI include paths**: Does `/include:` work with custom paths, or does it only look inside the terminal's `MQL5/Include`? Need to test.

3. **Portable terminal first login**: Does a fresh portable terminal auto-download server lists, or do we need to pre-populate config? The `.ini` with `Server=MetaQuotes-Demo` should handle this.

4. **DLL import in portable mode**: Does `AllowDllImport=1` in the `.ini` get respected on first run, or does MT5 show a confirmation dialog?

5. **Process cleanup**: When killing `terminal64.exe`, does it cleanly release sockets, or do ports stay in TIME_WAIT?

6. **Multiple terminals, same server**: Can two terminals be logged into the same broker/server with different accounts simultaneously? (Should work — they're independent processes.)

7. **terminal64.exe vs terminal.exe**: The new MT5 might only have `terminal64.exe`. Verify the actual filename.

---

## Risk Assessment

| Risk | Impact | Mitigation |
|------|--------|------------|
| Portable copy too large (400MB × N) | Disk space | Test minimal symlink approach; warn user |
| MetaEditor64 CLI doesn't work as expected | Can't auto-compile | Pre-compile .ex5 in main terminal, deploy binary |
| MT5 shows GUI dialogs on first launch | Blocks automation | Use `/portable` + full `.ini` to suppress; test headless |
| Winsock EA crashes terminal | Lose all accounts on that terminal | Each account is isolated in its own terminal |
| mobjoy0 socket code has bugs | Bridge unreliable | We rewrite the socket layer ourselves, keep it minimal |
| Auth token can be extracted from .set file | Security | .set file is local-only; warn if machine is shared |

---

## Config Changes to `arpabox.local.toml`

```toml
[mt5]
terminal_path = "C:/Users/<username>/AppData/Roaming/MetaQuotes/Terminal/<terminal-hash>/MQL5"
install_path = "C:/Program Files/MetaTrader 5"               # NEW: base install
terminals_dir = "C:/ArpaBox/terminals"                        # NEW: managed instances
bridge_base_port = 8890                                       # NEW: first EA port

[accounts.c5c370ab]
platform = "mt5"
label = "Demo MT5 - MetaQuotes"
environment = "demo"
enabled = true
bridge_port = 8890        # NEW: assigned port for this account
bridge_token = "..."      # NEW: auth token (in credentials.toml)

[accounts.274ac072]
platform = "mt5"
label = "Demo MT5 - FTMO"
environment = "demo"
enabled = true
bridge_port = 8891        # NEW: assigned port
bridge_token = "..."      # NEW: auth token (in credentials.toml)
```

---

## Legacy Python Bridge (Option A — Fallback)

Kept operational as-is. Two improvements:

1. **Add mutex** to `mt5_service.py`: Wrap login+query in an `asyncio.Lock()` to prevent race conditions when multiple accounts are queried concurrently.
2. **Add `/api/health` endpoint**: Return `{"ok": true}` for parity with the EA bridge.

The Python bridge remains the fallback if:
- MT5 is not installed locally (e.g., running cockpit on a different machine)
- Terminal provisioning fails
- User explicitly prefers it

Backend detects which bridge to use per account: if `bridge_port` is set and the EA responds, use EA. Otherwise, fall through to Python bridge on `:8510`.
