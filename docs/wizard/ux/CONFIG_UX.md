# Configuration -- UX Simulation

Simulation navigating the **Configuration** menu in the wizard.

---

## Entry

```
? What do you want to do?
  > Configuration
```

---

## Configuration Main Menu

```
? What to configure?
  > Edit arpabox.toml     -- Open config in VS Code
    View current paths    -- Configured paths
    Verify environment    -- Deps, APIs, connections
    Credentials           -- API keys status  [NEW]
    <- Back
```

---

## Edit arpabox.toml

```
[ArpaBox] Opening arpabox.toml in VS Code...
```

> Opens with `code arpabox.toml`. If it does not exist -> error with instructions.
> Same as current.

---

## View Current Paths

```
+------------------------------------------------+
|           Configured Paths                      |
|                                                 |
|  Workspace root      C:\Users\...\arpabox      |
|  Default source      eToro API                  |
|  MT5 terminal        C:\Users\...\MQL5          |
|  Pines dir           scripts/pines/pine         |
|  SubIndicators       scripts/pines/pine/subindicators |
|  Python output       scripts/pines/py           |
|  MQL5 output         scripts/pines/mq5          |
|  Manifest            scripts/tools/pines2pine/manifest |
|  Logs base           logs                       |
|  Deploy indicators   Indicators/ArpaBox         |
|  Deploy experts      Experts/ArpaBox            |
|                                                 |
+------------------------------------------------+
```

> Change: "Default platform" -> "Default source". Rest unchanged.

---

## Verify Environment

```
Verifying dependencies...

  Python         3.11.9    OK
  questionary    2.1.0     OK
  rich           13.9.4    OK
  pydantic       2.10.3    OK
  httpx          0.28.1    OK
  yfinance       0.2.48    OK
  MetaTrader5    5.0.45    OK

Verifying connections...

  eToro API      https://public-api.etoro.com/api/v1   200 OK     OK
  Yahoo Finance  GC=F (test ticker)                     OK         OK
  MetaTrader 5   Terminal                               Not open   WARN
```

> Changes vs current:
> - Adds yfinance and MetaTrader5 to package verification
> - New: real API connection test (health check)
> - eToro: GET to public endpoint to verify
> - Yahoo: attempts fetch of a known ticker
> - MT5: attempts `mt5.initialize()` to check if terminal is open
> - WARN is not a fatal error, just a notice

---

## Credentials (NEW)

```
? Credentials
  > View current status
    Setup instructions
    <- Back
```

### View current status

```
+------------------------------------------------+
|           Credentials Status                    |
|                                                 |
|  ARPABOX_ETORO_API_KEY       OK configured      |
|  ARPABOX_ETORO_USER_KEY      OK configured      |
|  MT5 Login                   WARN not verified   |
|                                                 |
+------------------------------------------------+
```

> Only verifies that env vars exist (does not show values).
> MT5 uses terminal login/password, not env vars.

### Setup instructions

```
+------------------------------------------------+
|          Configure Credentials                  |
|                                                 |
|  Credentials are configured as system           |
|  environment variables. NEVER in arpabox.toml   |
|                                                 |
|  Windows (PowerShell):                          |
|  $env:ARPABOX_ETORO_API_KEY = "your-api-key"   |
|  $env:ARPABOX_ETORO_USER_KEY = "your-user-key" |
|                                                 |
|  Permanent (System Properties):                 |
|  setx ARPABOX_ETORO_API_KEY "your-api-key"     |
|                                                 |
|  MetaTrader 5:                                  |
|  Configure login/password directly in the       |
|  MT5 terminal (File -> Login to Trade Account)  |
|                                                 |
+------------------------------------------------+
```

---

## Changes vs Current

| Before | Now |
|-------|-------|
| 3 options (edit/paths/deps) | 4 options (+credentials) |
| Only verifies pip packages | + API connection health check |
| No yfinance/MT5 in deps | All packages verified |
| No credential info | Env var status + instructions |
| "Default platform" | "Default source" |
