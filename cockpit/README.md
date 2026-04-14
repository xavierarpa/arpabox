# ArpaBox Cockpit

> The unified command center for the ArpaBox automated trading system.

**Cockpit** is the web-based dashboard that lets you operate, monitor, configure, and analyze the entire ArpaBox ecosystem from a single interface — across all platforms (eToro, MetaTrader 5, TradingView), all environments (backtest, demo, real), and all strategy engines.

## Why "Cockpit"?

Like a pilot's cockpit, this dashboard gives you full visibility and control over every system from one seat:
- Real-time instrument panels (P/L, positions, signals)
- Engine controls (start/stop agents, switch modes)
- Navigation tools (analysis, scanning, backtesting)
- Warning systems (risk limits, errors, safeguards)

## Documentation

| Document | Description |
|----------|-------------|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, backend/frontend split, data flow |
| [REQUIREMENTS.md](docs/REQUIREMENTS.md) | Feature requirements organized by module |
| [UI_PLAN.md](docs/UI_PLAN.md) | UI/UX wireframe descriptions, page layouts, navigation |
| [TECH_STACK.md](docs/TECH_STACK.md) | Technology choices, dependencies, rationale |
| [ROADMAP.md](docs/ROADMAP.md) | Phased action plan with milestones |

## Quick Start

> Not yet implemented. See [ROADMAP.md](docs/ROADMAP.md) for development phases.

## Project Structure (Planned)

```
cockpit/
├── docs/                  # Planning & architecture documentation
├── backend/               # Python FastAPI server (bridge to ArpaBox core)
│   ├── api/               # REST + WebSocket endpoints
│   ├── services/          # Business logic layer
│   └── main.py            # Uvicorn entry point
├── frontend/              # Angular 21 SPA
│   ├── src/
│   │   ├── app/
│   │   │   ├── core/      # Auth, interceptors, guards
│   │   │   ├── shared/    # Reusable components, pipes, directives
│   │   │   ├── features/  # Lazy-loaded feature modules
│   │   │   └── layout/    # Shell, sidebar, topbar
│   │   ├── assets/
│   │   └── environments/
│   └── angular.json
└── README.md
```
