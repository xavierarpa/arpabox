# TODO ArpaBox

## Priority
- [ ] Improve .pine quality (work with AI feeding it object JSONs to refine their movements)
- [ ] Verify pine2mq5 generates correctly, both indicator and expert (i.e. strategy)
- [ ] Test that it trades correctly and handles risk management

## Bugs / Incomplete
- [ ] pine2mq5: Tuple unpacking not implemented (`packages/tools/src/pine2mq5/`) — generates only a TODO comment

## Testing
- [ ] Create test infrastructure (`vitest`) — there's not a single test in the project
- [ ] Unit tests for the core: BoxEngine, BubbleEngine, StructureEngine, signals (`packages/core/`)
- [ ] Unit tests for the pine2js and pine2mq5 converters (`packages/tools/`)
- [ ] Integration tests for execution managers (eToro, MT5) (`packages/etoro/`, `packages/metatrader5/`)

## CI/CD
- [ ] Configure GitHub Actions: lint + tests on each push/PR
- [ ] Automate MT5 deploy in CI (or at least validate compilation)

## MT5 Bridge EA (see `docs/MT5_BRIDGE_EA_PLAN.md`)
- [ ] Write `ArpaBox_Bridge.mq5` — HTTP server EA (`scripts/platforms/metatrader5/bridge/mql5/`)
- [ ] Vendor `JAson.mqh`, write `SocketLib.mqh`, `HttpLib.mqh`, `BridgeEndpoints.mqh`
- [ ] Verify MetaEditor64 CLI compilation with custom include paths
- [ ] Build `terminal-manager.ts` — auto-provision portable MT5 instances (`cockpit/backend/src/mt5/`)
- [ ] Refactor `accounts.ts` to route per-account via bridge port instead of sequential `mt5Login()`
- [ ] Add mutex to legacy Python bridge as fallback (`legacy/metatrader5/bridge/mt5_service.py`)
- [ ] Cockpit UI: terminal status badges, auto-provision on account create

## Future Improvements
- [ ] Telegram/Discord alerts when signals are detected or positions are opened
- [ ] Automated walk-forward optimization with backtest data
- [ ] Cross-platform comparison: same instruments on eToro vs MT5 to validate consistency
- [ ] LLM agent integration (agent.py, llm_analyst.py, safeguards.py — not yet migrated to TS)

## Trade Viewer (Cockpit Frontend)
- [ ] **Symbol selector redesign**: Replace current symbol dropdown with action-based grouping.
  Each item should display the action name (e.g. `XAUUSD`) with the trade count and total P&L
  result (e.g. `XAUUSD (5 trades, +32.50)`). Selecting an action should filter the trade list
  to show only trades for that symbol/action. The trade dropdown then shows the filtered trades.
