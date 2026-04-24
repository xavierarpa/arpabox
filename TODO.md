# TODO ArpaBox

## Priority
- [ ] Improve .pine quality (work with AI feeding it object JSONs to refine their movements)
- [ ] Verify pine2mq5 generates correctly, both indicator and expert (i.e. strategy)
- [ ] Test that it trades correctly and handles risk management

## Bugs / Incomplete
- [ ] Trade Viewer Pine: remaining polish from [docs/TRADE_VIEWER_PINE_DIAGNOSIS.md](docs/TRADE_VIEWER_PINE_DIAGNOSIS.md) — label-style tails, `bgcolor`/`barcolor`/`fill` primitives, source-map-based Pine line in evaluation errors, centralised `PineSession` service, Web Worker evaluation for long series, arrowhead rendering on lines (`cockpit/frontend/src/app/pages/logs/trade-viewer/`, `pine-runtime.ts`)
- [ ] Backtest page fails for source "etoro" with "Backtest for source \"etoro\" is not yet available in the TypeScript runtime. Only \"yahoo\" (TradingView) is currently supported." — either implement eToro backtest runtime or hide/disable the eToro option in the backtest form (`cockpit/backend/src/api/backtest.ts`, `cockpit/frontend/src/app/pages/backtest/`)
- [ ] pine2mq5: Tuple unpacking not implemented (`packages/tools/src/pine2mq5/`) — generates only a TODO comment
- [ ] Remove tracked generated/dependency artifacts still present in git history and index review (`cli/dist/`, `cli/node_modules/`)
- [ ] Verify eToro demo manual trading with a token that has trading-write permission and replace the generic write probe with a trading-capability check (`cockpit/backend/src/api/accounts.ts`, `cockpit/frontend/src/app/pages/accounts/account-detail/`)

## Testing
- [ ] Create test infrastructure (`vitest`) — there's not a single test in the project
- [ ] Unit tests for the core: BoxEngine, BubbleEngine, StructureEngine, signals (`packages/core/`)
- [ ] Integration tests for execution managers (eToro, MT5) (`packages/etoro/`, `packages/metatrader5/`)

## CI/CD
- [ ] Configure GitHub Actions: lint + tests on each push/PR
- [ ] Automate MT5 deploy in CI (or at least validate compilation)

## MT5 Bridge EA (see `docs/MT5_BRIDGE_EA_PLAN.md`)
- [ ] Auto-provision on account create: when user adds MT5 account with password, auto-deploy portable terminal + EA
- [ ] End-to-end test: launch portable terminal via TerminalManager, verify EA health endpoint responds
- [ ] WebSocket streaming from EA to cockpit (P3 — future phase)

## Future Improvements
- [ ] Telegram/Discord alerts when signals are detected or positions are opened
- [ ] Automated walk-forward optimization with backtest data
- [ ] Cross-platform comparison: same instruments on eToro vs MT5 to validate consistency
- [ ] LLM agent integration (agent.py, llm_analyst.py, safeguards.py — not yet migrated to TS)
- [ ] Implement account snapshot reports from account detail and surface them in Logs (see `docs/frontend/ACCOUNT_REPORT_LOGS_ANALYSIS.md`; `cockpit/backend/src/api/accounts.ts`, `cockpit/backend/src/api/logs.ts`, `cockpit/frontend/src/app/pages/accounts/account-detail/`, `cockpit/frontend/src/app/pages/logs/`)

## Trade Viewer (Cockpit Frontend)
- [ ] **Symbol selector redesign**: Replace current symbol dropdown with action-based grouping.
  Each item should display the action name (e.g. `XAUUSD`) with the trade count and total P&L
  result (e.g. `XAUUSD (5 trades, +32.50)`). Selecting an action should filter the trade list
  to show only trades for that symbol/action. The trade dropdown then shows the filtered trades.