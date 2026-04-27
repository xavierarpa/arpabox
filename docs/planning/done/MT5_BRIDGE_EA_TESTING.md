# MT5 Bridge EA — Testing Guide

## Prerequisites

- MetaTrader 5 installed at `C:\Program Files\MetaTrader 5\`
- Compiled EA at `MQL5\Experts\ArpaBox\ArpaBox_Bridge.ex5`
- Cockpit backend running on port 8000
- An MT5 account (demo or real) with login, password, and server name

---

## Step 1 — Attach the EA manually in MT5

1. Open **MetaTrader 5** (normal mode, not portable)
2. Log in to your account
3. Go to **Tools → Options → Expert Advisors**:
   - ✅ Allow algorithmic trading
   - ✅ Allow DLL imports (**critical** — the EA uses `Ws2_32.dll` for Winsock)
4. Open any chart (e.g. XAUUSD H1)
5. In the **Navigator** panel, expand **Expert Advisors → ArpaBox**
6. Drag **ArpaBox_Bridge** onto the chart
7. In the EA settings dialog:
   - `InpHttpPort` = **8890**
   - `InpAuthToken` = leave empty (disables auth for testing)
   - `InpTimerMs` = **50**
8. Click **OK**
9. Check the **Experts** tab — you should see:
   ```
   ArpaBox Bridge EA | HTTP server listening on port 8890
   ```

> If you see Winsock errors, make sure DLL imports are enabled.

---

## Step 2 — Test the EA endpoints directly

Open PowerShell and run these commands one by one:

```powershell
# Health check — confirms EA is alive
Invoke-RestMethod -Uri 'http://127.0.0.1:8890/api/health'

# Account info — balance, equity, margin, etc.
Invoke-RestMethod -Uri 'http://127.0.0.1:8890/api/account-info'

# Open positions
Invoke-RestMethod -Uri 'http://127.0.0.1:8890/api/positions'

# Pending orders
Invoke-RestMethod -Uri 'http://127.0.0.1:8890/api/orders'

# Symbol info (replace XAUUSD with your symbol)
Invoke-RestMethod -Uri 'http://127.0.0.1:8890/api/symbol-info?symbol=XAUUSD'

# Latest tick (bid/ask)
Invoke-RestMethod -Uri 'http://127.0.0.1:8890/api/tick?symbol=XAUUSD'

# Trade history (last 30 days)
$from = [int][double]::Parse((Get-Date).AddDays(-30).ToUniversalTime().Subtract([datetime]'1970-01-01').TotalSeconds.ToString())
$to   = [int][double]::Parse((Get-Date).ToUniversalTime().Subtract([datetime]'1970-01-01').TotalSeconds.ToString())
Invoke-RestMethod -Uri "http://127.0.0.1:8890/api/history/deals?from=$from&to=$to"
```

### Expected responses

**Health:**
```json
{ "ok": true, "login": 12345678, "server": "MetaQuotes-Demo", "name": "Your Name", "company": "MetaQuotes", "build": 4530 }
```

**Account info:**
```json
{ "login": 12345678, "balance": 10000.0, "equity": 10000.0, "margin": 0, "free_margin": 10000.0, ... }
```

If any endpoint returns nothing or hangs, check the **Experts** tab in MT5 for errors.

---

## Step 3 — Test the Cockpit terminal management API

These endpoints let you provision and manage portable MT5 instances from the backend.

```powershell
# List all managed terminals (should be empty initially)
Invoke-RestMethod -Uri 'http://localhost:8000/api/mt5/terminals'

# Provision a new terminal instance
# Replace the credentials with your actual MT5 account
$body = @{
    login    = 12345678
    password = "your_password"
    server   = "MetaQuotes-Demo"
    symbol   = "XAUUSD"
    period   = "H1"
} | ConvertTo-Json

Invoke-RestMethod -Uri 'http://localhost:8000/api/mt5/terminals/YOUR_ACCOUNT_ID/provision' `
    -Method POST -Body $body -ContentType 'application/json'

# Launch the terminal (starts terminal64.exe in portable mode)
Invoke-RestMethod -Uri 'http://localhost:8000/api/mt5/terminals/YOUR_ACCOUNT_ID/launch' `
    -Method POST

# Check terminal status + health
Invoke-RestMethod -Uri 'http://localhost:8000/api/mt5/terminals/YOUR_ACCOUNT_ID'

# Stop the terminal
Invoke-RestMethod -Uri 'http://localhost:8000/api/mt5/terminals/YOUR_ACCOUNT_ID/stop' `
    -Method POST
```

> `YOUR_ACCOUNT_ID` is the account ID from `arpabox.toml` (e.g. `5fb4796b`).

### What provision does

1. Creates `.mt5-portables/mt5_<id>/` with a copy of `terminal64.exe`
2. Deploys the EA source + includes into the portable `MQL5/` directory
3. Compiles the EA with MetaEditor64
4. Generates `bridge.ini` (login, server, chart) and `bridge.set` (port, auth token)

### What launch does

1. Starts `terminal64.exe /portable /config:bridge.ini`
2. The terminal auto-loads the EA on the configured chart
3. Polls the health endpoint until it responds (up to 30s)
4. Sets status to `running` or `unhealthy`

---

## Step 4 — Test through the accounts endpoint

If you have an MT5 account configured in `arpabox.toml` and its terminal is running:

```powershell
# Test connection
Invoke-RestMethod -Uri 'http://localhost:8000/api/accounts/YOUR_MT5_ACCOUNT_ID/test' `
    -Method POST

# Get full account info (balance, positions, orders)
Invoke-RestMethod -Uri 'http://localhost:8000/api/accounts/YOUR_MT5_ACCOUNT_ID/info'
```

---

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| EA shows "DLL imports not allowed" | DLL imports disabled | Tools → Options → Expert Advisors → ✅ Allow DLL imports |
| `Invoke-RestMethod` hangs | EA not running or wrong port | Check Experts tab, verify port matches |
| `ECONNREFUSED` on port 8890 | EA socket not started | Restart EA, check for Winsock init errors in Experts tab |
| Provision fails with "Cannot copy terminal64.exe" | MT5 not installed at expected path | Verify `C:\Program Files\MetaTrader 5\terminal64.exe` exists |
| Compilation fails | Missing include files | Check that `MQL5/Include/ArpaBox/*.mqh` and `MQL5/Include/Trade/` were copied |
| Health returns `null` after launch | Terminal still starting | Wait 30s, the EA needs time to initialize Winsock |
| `401 Unauthorized` | Auth token mismatch | Set `InpAuthToken` to empty for testing, or match the generated token |

---

## Architecture summary

```
┌─────────────┐     HTTP :8890      ┌──────────────────────┐
│  Cockpit    │ ──────────────────► │  MT5 Terminal        │
│  Backend    │                     │  ┌────────────────┐  │
│  (Node.js)  │  bridgeCall()       │  │ ArpaBox_Bridge │  │
│             │                     │  │ EA (Winsock2)  │  │
└─────────────┘                     │  └────────────────┘  │
       │                            └──────────────────────┘
       │ manages
       ▼
┌─────────────────┐
│ TerminalManager │  provision / launch / stop / health
│ (singleton)     │  one portable instance per account
└─────────────────┘
```

Each MT5 account gets its own `terminal64.exe` process with a dedicated port (8890 + index), eliminating the race condition from the old single-process Python bridge.
