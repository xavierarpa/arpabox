# TODO ArpaBox

> Active queue: only items here are on the immediate critical path.
> Deferred work (Trade Viewer Pine polish, Trade Viewer live ticks, Telegram/Discord alerts, etc.) lives in [docs/FUTURE_IMPROVEMENTS_MANUAL.md](docs/FUTURE_IMPROVEMENTS_MANUAL.md). Do **not** start those without an explicit prompt from the user.
> EA demo deployment checklist: [docs/planning/ARPABOX_STRATEGY_DEMO_TEST.md](docs/planning/ARPABOX_STRATEGY_DEMO_TEST.md).

## Priority
- [ ] Unify Simulator + Backtest — `/run` wizard implements Steps 1–9 (Manual delegates to `/simulator` with prefilled query params; Bot calls `/api/backtest/run` and surfaces Open Report). Pending:
  - [ ] Extract chart panel from `pages/simulator/` into a reusable `ChartPanelComponent` so `/run` Bot can replay inline (Step 7) instead of jumping to `/logs/.../tradeviewer`
  - [ ] Real progress streaming for Bot runs (SSE or WebSocket) — current Step 6 only shows an indeterminate bar until the request resolves
  - [ ] Migrate run storage from `logs/<source>/backtest/<runId>/` to `logs/<source>/<mode>/<runId>/` (manifest already written, listing endpoints still scan `backtest/` only)
  - [ ] MT5 source, real Agent + ML modes (currently stub cards marked "Soon")
  - Plan: [docs/planning/BACKTEST_SIMULATOR_UNIFICATION.md](docs/planning/BACKTEST_SIMULATOR_UNIFICATION.md)

## Future Improvements
- [ ] Telegram/Discord alerts when signals are detected or positions are opened
