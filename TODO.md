# TODO ArpaBox

> Active queue: only items here are on the immediate critical path.
> Deferred work (Trade Viewer Pine polish, Trade Viewer live ticks, Telegram/Discord alerts, etc.) lives in [docs/FUTURE_IMPROVEMENTS_MANUAL.md](docs/FUTURE_IMPROVEMENTS_MANUAL.md). Do **not** start those without an explicit prompt from the user.
> EA demo deployment checklist: [docs/planning/ARPABOX_STRATEGY_DEMO_TEST.md](docs/planning/ARPABOX_STRATEGY_DEMO_TEST.md).

## Priority
- [ ] Tester page (renamed from `/run`) and chart screen — full pending list lives in [docs/planning/TESTER_TODO.md](docs/planning/TESTER_TODO.md). Highlights:
  - [ ] `/api/backtest/run` should return the produced `runId` so the Tester does not have to guess via "first tradingview run"
  - [ ] Extract chart panel from `pages/simulator/` into a reusable `ChartPanelComponent` so `/tester` Bot can replay inline (Step 7) instead of jumping to `/logs/.../tradeviewer`
  - [ ] Real progress streaming for Bot runs (SSE) — current Step 6 only shows an indeterminate bar
  - [ ] Migrate run storage from `logs/<source>/backtest/<runId>/` to `logs/<source>/<mode>/<runId>/` (manifest written, listing endpoints still scan `backtest/`)
  - [ ] MT5 source for backtests, real Agent + ML modes (today stub cards marked "Soon")
  - Plan: [docs/planning/BACKTEST_SIMULATOR_UNIFICATION.md](docs/planning/BACKTEST_SIMULATOR_UNIFICATION.md)

## Future Improvements
- [ ] Telegram/Discord alerts when signals are detected or positions are opened
