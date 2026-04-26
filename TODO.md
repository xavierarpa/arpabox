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

## MT5 Bridge EA (see `docs/MT5_BRIDGE_EA_PLAN.md`)
- [ ] Trade Viewer live ticks integration — overlay current bid/ask on the active candle when a Trade Viewer session is bound to an MT5 account (`cockpit/frontend/src/app/pages/logs/trade-viewer/`, reuse `cockpit/frontend/src/app/core/mt5-stream.service.ts`)

## Future Improvements
- [ ] Telegram/Discord alerts when signals are detected or positions are opened
- [ ] Automated walk-forward optimization with backtest data
- [ ] LLM agent integration (agent.py, llm_analyst.py, safeguards.py — not yet migrated to TS)