# ArpaBox Cockpit — Architecture & Workflow

## Overview

ArpaBox has **two interfaces** to the same underlying toolset:

| Interface | Type | Status | Entry Point |
|-----------|------|--------|-------------|
| **Wizard CLI** | Terminal (interactive) | Legacy, still works | `python -m arpabox` |
| **Cockpit** | Web app (browser) | New, in development | `localhost:4200` |

Both call the **exact same tools and scripts**. The Cockpit does NOT wrap or call the wizard — it calls the same underlying commands directly via subprocess.

---

## The Two Workflows

### OLD WAY — Wizard CLI (Terminal)

```
┌──────────────────────────────────────────────────────────┐
│  Terminal                                                 │
│                                                           │
│  $ python -m arpabox                                      │
│                                                           │
│  ┌──────────────────────────────────────┐                 │
│  │  ArpaBox Wizard (interactive menu)   │                 │
│  │                                      │                 │
│  │  > 📊 Backtest                       │                 │
│  │    🤖 Operate                        │                 │
│  │    📄 Reports                        │                 │
│  │    🔧 Tools ──────────────────┐      │                 │
│  │    ⚙  Settings                │      │                 │
│  │    ✕  Exit                    │      │                 │
│  └───────────────────────────────┼──────┘                 │
│                                  │                        │
│                                  ▼                        │
│  ┌──────────────────────────────────────┐                 │
│  │  Tools Submenu                       │                 │
│  │                                      │                 │
│  │  > 🌲 Pine Tools (pine2py, etc.)     │                 │
│  │    📦 Deploy to MT5                  │                 │
│  │    🧹 Clean Logs  ───────────┐       │                 │
│  │    🧹 Clean Caches           │       │                 │
│  │    ← Back                    │       │                 │
│  └──────────────────────────────┼───────┘                 │
│                                 │                         │
│                                 ▼                         │
│  subprocess.run(["python", "scripts/tools/clean_logs.py"  │
│                   , "All"])                                │
│                                 │                         │
│                                 ▼                         │
│  Cleaning logs: All...                                    │
│  ✓ Done                                                   │
└──────────────────────────────────────────────────────────┘
```

**Flow:** You → Terminal → Wizard menu → selects tool → `subprocess.run()` → script runs → output in terminal.

---

### NEW WAY — Cockpit (Browser)

```
┌─────────────────────────────────────────────────────────────────────┐
│  BROWSER (localhost:4200)                                            │
│                                                                      │
│  ┌──────────────────────────────────────────────────────────────┐    │
│  │  Angular Frontend (Cockpit)                                  │    │
│  │                                                              │    │
│  │  Sidebar: Dashboard | Backtest | Logs | Tools | Config | ... │    │
│  │                                                              │    │
│  │  Click "Tools" → Click "Clean Logs" → Select "All" → [Run]  │    │
│  │      │                                                       │    │
│  │      ▼                                                       │    │
│  │  ApiService.runTool({ tool: "clean_logs", target: "All" })   │    │
│  │      │                                                       │    │
│  │      ▼  HTTP POST /api/tools/run                             │    │
│  └──────┼───────────────────────────────────────────────────────┘    │
└─────────┼────────────────────────────────────────────────────────────┘
          │
          │  proxy forwards /api → localhost:8000
          ▼
┌─────────────────────────────────────────────────────────────────────┐
│  FASTAPI BACKEND (localhost:8000)                                    │
│                                                                      │
│  POST /api/tools/run  { tool: "clean_logs", target: "All" }         │
│      │                                                               │
│      ├─ 1. Validate tool is whitelisted ✓                            │
│      ├─ 2. Validate target is in ["All","etoro","tradingview","mt5"] │
│      ├─ 3. Build command: ["python", "scripts/tools/clean_logs.py",  │
│      │                      "All"]                                   │
│      │                                                               │
│      ▼                                                               │
│  subprocess.run(cmd, capture_output=True, cwd=workspace_root)        │
│      │                                                               │
│      ▼                                                               │
│  Return JSON: { exit_code: 0,                                        │
│                 stdout: "Cleaning logs: All...",                      │
│                 stderr: "" }                                         │
└──────┬──────────────────────────────────────────────────────────────┘
       │
       │  JSON response
       ▼
┌─────────────────────────────────────────────────────────────────────┐
│  BROWSER                                                             │
│  ┌─────────────────────────────────────┐                             │
│  │  Console Output                     │                             │
│  │  Cleaning logs: All...              │                             │
│  │  ─────────────────────              │                             │
│  │  Exit code: 0            (green)    │                             │
│  └─────────────────────────────────────┘                             │
└─────────────────────────────────────────────────────────────────────┘
```

**Flow:** You → Browser → Click button → Angular sends HTTP → FastAPI receives → `subprocess.run()` → same script runs → output returned as JSON → displayed in browser console.

---

## Side-by-Side Comparison

```
              WIZARD CLI                        COCKPIT
              ──────────                        ───────
  Entry       Terminal                          Browser (localhost:4200)
  Menu        Interactive (questionary)         Sidebar + clickable cards
  Config      arpabox.toml (read by wizard)     arpabox.toml (read by backend)
  Tools       subprocess.run(python ...)        subprocess.run(python ...) ← SAME
  Output      Printed to terminal               Returned as JSON → rendered in UI
  Pine files  Wizard scans scripts/pines/       Backend scans scripts/pines/
  Logs        Wizard reads logs/ folder         Backend reads logs/ folder
  Settings    Wizard edits arpabox.toml         Backend reads/writes arpabox.toml
```

**Key insight:** Both interfaces execute the EXACT same commands. The backend is just a web wrapper around the same `subprocess.run()` calls the wizard makes.

---

## What Each Layer Does

### Frontend (Angular — `cockpit/frontend/`)

- **Pure UI** — buttons, forms, dropdowns, result display
- Knows nothing about Python, scripts, or file paths
- Sends HTTP requests to `/api/*` endpoints
- Receives JSON responses and renders them

### Backend (FastAPI — `cockpit/backend/`)

- **HTTP → subprocess bridge**
- Receives structured requests from frontend
- Validates input (whitelisted tools, safe filenames, valid targets)
- Builds commands and runs them via `subprocess.run()`
- Reads files (config, logs) from the workspace
- Returns structured JSON responses
- Security: only allows whitelisted tools, prevents path traversal

### Shared Tools (`scripts/tools/`)

- **The actual logic** — pine2py, pine2mq5, pines2pine, clean_logs, clean_caches
- Standalone Python modules/scripts
- Called by BOTH wizard and backend identically
- Don't know or care who's calling them

### Wizard CLI (`scripts/core/arpabox/wizard/`)

- **Interactive terminal UI** using `questionary` library
- Same subprocess calls as backend
- Still works independently — legacy but not deprecated

---

## Architecture Diagram

```
                    ┌─────────────────────────┐
                    │     arpabox.toml         │  ← shared config
                    │     (workspace root)     │
                    └────────┬────────────────┘
                             │ read/write
              ┌──────────────┼──────────────┐
              │              │              │
              ▼              ▼              ▼
     ┌────────────┐  ┌────────────┐  ┌────────────────┐
     │ Wizard CLI │  │  Backend   │  │   Direct CLI   │
     │ (terminal) │  │  (FastAPI) │  │ (python -m     │
     │            │  │            │  │  pine2py ...)   │
     └─────┬──────┘  └─────┬──────┘  └──────┬─────────┘
           │               │                │
           │  subprocess   │  subprocess    │  direct
           │               │                │
           ▼               ▼                ▼
     ┌─────────────────────────────────────────────┐
     │           Shared Tool Modules               │
     │                                             │
     │  scripts/tools/pine2py/                     │
     │  scripts/tools/pine2mq5/                    │
     │  scripts/tools/pines2pine/                  │
     │  scripts/tools/clean_logs.py                │
     │  scripts/tools/clean_caches.py              │
     │                                             │
     └──────────────────┬──────────────────────────┘
                        │ operates on
                        ▼
     ┌─────────────────────────────────────────────┐
     │           Workspace Files                   │
     │                                             │
     │  scripts/pines/pine/*.pine   (source)       │
     │  scripts/pines/py/*.py       (output)       │
     │  scripts/pines/mq5/*.mq5    (output)        │
     │  logs/                       (logs)         │
     └─────────────────────────────────────────────┘
```

---

## Available Backend Endpoints

| Endpoint | Method | What it does |
|----------|--------|--------------|
| `/api/health` | GET | Returns `{ status: "ok", version: "0.1.0" }` |
| `/api/config` | GET | Reads `arpabox.toml` → returns parsed JSON |
| `/api/config/raw` | GET | Returns raw TOML text |
| `/api/config/raw` | PUT | Saves new TOML content (validates syntax first) |
| `/api/logs/backtests` | GET | Lists all backtest runs with summaries |
| `/api/logs/backtests/{platform}/{run_id}/summary` | GET | Returns summary.json for a run |
| `/api/logs/backtests/{platform}/{run_id}/report` | GET | Returns REPORT.md for a run |
| `/api/tools` | GET | Lists all available tools |
| `/api/tools/pine-files` | GET | Lists all `.pine` files in the workspace |
| `/api/tools/run` | POST | Executes a whitelisted tool, returns stdout/stderr |

---

## Security Model

The backend **does NOT** accept arbitrary commands. It only runs:

1. **Five whitelisted tools** — `pine2py`, `pine2mq5`, `pines2pine`, `clean_logs`, `clean_caches`
2. **Validated inputs** — filenames must match `^[\w\-./]+\.pine$`, targets must be in `{All, etoro, tradingview, metatrader5}`
3. **Path traversal blocked** — resolved file paths must stay within workspace root
4. **Timeout** — 120 seconds max per tool execution

---

## Project Structure

```
cockpit/
├── frontend/          ← Angular app (UI only)
│   ├── src/app/
│   │   ├── core/api.service.ts     ← HTTP client for all /api calls
│   │   ├── pages/tools/            ← Tools page (cards, detail, console)
│   │   ├── pages/dashboard/        ← Dashboard
│   │   ├── pages/backtest/         ← Backtest (placeholder)
│   │   ├── pages/logs/             ← Logs (placeholder)
│   │   ├── pages/config/           ← Config (placeholder)
│   │   └── pages/accounts/         ← Accounts (placeholder)
│   └── proxy.conf.json             ← /api → localhost:8000
│
├── backend/           ← FastAPI (HTTP → subprocess bridge)
│   ├── main.py                     ← App factory, CORS, routers
│   ├── core/config.py              ← Settings, arpabox.toml loader
│   └── api/
│       ├── health.py               ← GET /api/health
│       ├── config.py               ← GET/PUT /api/config
│       ├── logs.py                 ← GET /api/logs/backtests
│       └── tools.py                ← GET/POST /api/tools
│
├── docs/              ← All cockpit documentation
│   ├── ARCHITECTURE.md
│   ├── REQUIREMENTS.md
│   ├── ROADMAP.md
│   ├── TECH_STACK.md
│   ├── UI_PLAN.md
│   └── wizard/                     ← Wizard UX specs (reference)
│
└── terminal/          ← (reserved for future use)
```

---

## FAQ

**Q: Does the backend call the wizard?**
A: No. Backend calls the same scripts directly. Wizard and backend are siblings, not parent-child.

**Q: Can I still use the wizard CLI?**
A: Yes. `python -m arpabox` still works as before. Nothing was removed.

**Q: What if I add a new tool?**
A: Add it to both `wizard/tools_menu.py` AND `backend/api/tools.py` `TOOL_REGISTRY`. Both need updating independently.

**Q: Why two ports in development?**
A: `:4200` is Angular dev server (hot-reload for UI changes). `:8000` is FastAPI backend. The proxy config transparently bridges them. In production, FastAPI serves everything on one port.

**Q: What's `cockpit/terminal/` for?**
A: Reserved. Could be used for a web-based terminal emulator (xterm.js) in the future, letting you run wizard commands from the browser.
