# Tech Stack — ArpaBox Cockpit

## Backend

| Component | Choice | Version | Rationale |
|-----------|--------|---------|-----------|
| **Runtime** | Python | 3.11+ | ArpaBox core is Python — direct imports, zero translation |
| **Framework** | FastAPI | 0.115+ | Async native, auto OpenAPI docs, Pydantic v2 integration |
| **ASGI Server** | Uvicorn | 0.34+ | Fast, production-ready, reload for dev |
| **WebSockets** | FastAPI WebSocket | built-in | Native support in FastAPI/Starlette |
| **Validation** | Pydantic v2 | 2.x | Already used in ArpaBox core — reuse models directly |
| **File Locking** | filelock | 3.x | Prevent concurrent config writes |
| **Process Mgmt** | asyncio subprocess | stdlib | Agent lifecycle (spawn, monitor, kill) |
| **CORS** | FastAPI CORSMiddleware | built-in | Allow Angular dev server origin |
| **Static Files** | FastAPI StaticFiles | built-in | Serve Angular build in production |
| **Config** | python-dotenv | existing | Already used by ArpaBox for `.env` loading |
| **TOML** | tomllib | stdlib (3.11+) | Read `arpabox.toml` |

### Backend Python Dependencies (new)

```toml
[project]
dependencies = [
    "fastapi>=0.115",
    "uvicorn[standard]>=0.34",
    "filelock>=3.16",
    "websockets>=14.0",
    # ArpaBox core (editable install)
    "arpabox",
]

[project.optional-dependencies]
dev = [
    "pytest>=8.0",
    "pytest-asyncio>=0.24",
    "httpx>=0.28",  # for test client
]
```

---

## Frontend

| Component | Choice | Version | Rationale |
|-----------|--------|---------|-----------|
| **Framework** | Angular | 21.x | Strong typing, DI, built-in tooling, suitable for complex dashboards |
| **Language** | TypeScript | 5.6+ | Angular default, matches Pydantic discipline |
| **UI Library** | Angular Material | 21.x | Official, professional components, dark theme support |
| **Icons** | Material Symbols | latest | Consistent with Angular Material |
| **State** | NgRx Signal Store | latest | Lightweight signal-based state, no boilerplate |
| **Charts (trading)** | Lightweight Charts | 4.x | TradingView open source, MIT, financial chart focused |
| **Charts (metrics)** | ng2-charts (Chart.js) | 7.x | Equity curves, P/L charts, bar charts |
| **Code Editor** | Monaco Editor (ngx-monaco-editor) | latest | JSON/Pine syntax highlighting for config & script viewing |
| **HTTP** | Angular HttpClient | built-in | RxJS-based, interceptors, typed responses |
| **Fonts** | JetBrains Mono + Inter | latest | Monospace for data, sans-serif for UI |
| **Build** | Angular CLI + esbuild | 21.x | Fast builds, tree-shaking |

### Frontend Dependencies (package.json)

```json
{
  "dependencies": {
    "@angular/animations": "^21",
    "@angular/cdk": "^21",
    "@angular/common": "^21",
    "@angular/compiler": "^21",
    "@angular/core": "^21",
    "@angular/forms": "^21",
    "@angular/material": "^21",
    "@angular/platform-browser": "^21",
    "@angular/platform-browser-dynamic": "^21",
    "@angular/router": "^21",
    "@ngrx/signals": "^19",
    "lightweight-charts": "^4",
    "chart.js": "^4",
    "ng2-charts": "^7",
    "ngx-monaco-editor-v2": "^2",
    "rxjs": "^7",
    "tslib": "^2",
    "zone.js": "^0.15"
  },
  "devDependencies": {
    "@angular/cli": "^21",
    "@angular/compiler-cli": "^21",
    "@types/node": "^22",
    "typescript": "~5.6",
    "karma": "^6",
    "karma-chrome-launcher": "^3",
    "karma-jasmine": "^5",
    "jasmine-core": "^5"
  }
}
```

---

## Development Tools

| Tool | Purpose |
|------|---------|
| **Angular CLI** | Scaffold, generate, build, test |
| **Uvicorn --reload** | Hot reload backend |
| **VS Code** | Primary IDE (already used for ArpaBox) |
| **Angular DevTools** | Chrome extension for component inspection |
| **Swagger UI** | Auto-generated API docs at `/docs` |

---

## Key Library Details

### Lightweight Charts (Charting)

Why not recharts, highcharts, or D3?
- **Lightweight Charts** is built specifically for financial data by TradingView
- Native candlestick, volume, line series support
- Custom markers for signals, rectangles for boxes
- Real-time streaming updates
- Tiny bundle size (~45KB gzipped)
- MIT license, free for commercial use

Custom overlays needed:
- **Box rectangles**: Use `createBox()` plugin or custom series
- **Fibonacci lines**: Horizontal price lines with labels
- **Signal markers**: Use `setMarkers()` on candlestick series
- **MA500**: Line series overlay

### NgRx Signal Store

Why not full NgRx with Effects/Reducers?
- ArpaBox Cockpit is a **local tool**, not a massive enterprise app
- Signal Store provides reactive state with ~80% less boilerplate
- Computed signals replace selectors
- Methods replace actions+reducers
- Can always upgrade to full NgRx if complexity warrants

### Monaco Editor

Used for:
- JSON config editing (syntax highlighting, validation, formatting)
- Pine Script viewing (read-only, with `.pine` syntax via custom language)
- Log JSON viewing (formatted, collapsible)

---

## Architecture Decisions Record

### ADR-001: No Database
**Decision**: Use filesystem (JSON, JSONL, TOML) as data store.
**Why**: ArpaBox already stores everything in files. Adding a DB means data duplication, sync complexity, and migration overhead for zero benefit. Log files are append-only JSONL — fast to read sequentially.
**Trade-off**: Complex queries (e.g., "signals in last 7 days with P/L > $100") require in-memory filtering. Acceptable for local tool with moderate data volumes.

### ADR-002: Agent as Subprocess
**Decision**: Run trading agents as managed subprocesses, not in-process.
**Why**: Agent crash must not take down dashboard. Subprocess isolation means dashboard stays up, shows error, and can restart agent. Also allows running multiple agents (one per platform) in parallel.
**Trade-off**: Communication overhead via stdout/stderr JSON streams. Acceptable latency.

### ADR-003: Angular over React/Vue
**Decision**: Angular 21 for the frontend.
**Why**: User requested Angular. Also: strong typing aligns with ArpaBox's Pydantic discipline, built-in DI matches backend service pattern, Angular Material provides professional trading-desk components out of the box.

### ADR-004: WebSocket for Real-Time
**Decision**: Native WebSocket (not Socket.IO, not SSE).
**Why**: Bidirectional communication needed (future: send commands to agent from dashboard). FastAPI has native WS support. No need for Socket.IO's reconnection features — we handle that in Angular's WebSocketService with exponential backoff.

### ADR-005: Local-Only, No Auth
**Decision**: Bind to 127.0.0.1, no authentication in Phase 1.
**Why**: This is a personal trading tool running on the trader's machine. Network access is unnecessary. Auth adds complexity and false security (if someone has local access, auth is moot). Can add optional JWT in Phase 4 if remote access needed.

### ADR-006: Monorepo in /cockpit
**Decision**: Both backend and frontend live in `cockpit/` within the ArpaBox monorepo.
**Why**: Backend directly imports ArpaBox core (`pip install -e .`). Keeping everything in one repo avoids version sync issues. CI/CD (when added) can build everything in one pipeline.
