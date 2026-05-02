# TODO ArpaBox

> Active queue: only items here are on the immediate critical path.
> Deferred work (Trade Viewer Pine polish, Trade Viewer live ticks, Telegram/Discord alerts, etc.) lives in [docs/FUTURE_IMPROVEMENTS_MANUAL.md](docs/FUTURE_IMPROVEMENTS_MANUAL.md). Do **not** start those without an explicit prompt from the user.
> EA demo deployment checklist: [docs/planning/ARPABOX_STRATEGY_DEMO_TEST.md](docs/planning/ARPABOX_STRATEGY_DEMO_TEST.md).

## Priority
- [ ] Tester page (renamed from `/run`) and chart screen — full pending list lives in [docs/planning/TESTER_TODO.md](docs/planning/TESTER_TODO.md). Highlights:
  - [ ] Extract chart panel from `pages/simulator/` into a reusable `ChartPanelComponent` so `/tester` Bot can replay inline (Step 7) instead of jumping to `/logs/.../tradeviewer`
  - [ ] Migrate run storage from `logs/<source>/backtest/<runId>/` to `logs/<source>/<mode>/<runId>/` (manifest written, listing endpoints still scan `backtest/`)
  - [ ] Real Agent + ML modes (today stub cards marked "Soon")
  - [ ] eToro / MT5 backtests: live data already wired (`@arpabox/etoro`, `@arpabox/metatrader5`); pending: date-range support for MT5 (bridge has no `getCandlesRange` yet) and eToro symbol auto-discovery (today instruments must be pre-mapped in `scripts/platforms/etoro/config/instruments.json`).
  - [ ] Frontend unit tests + Playwright E2E — runtimes not configured yet (`@angular/build:unit-test` target + `@playwright/test`)
  - Plan: [docs/planning/BACKTEST_SIMULATOR_UNIFICATION.md](docs/planning/BACKTEST_SIMULATOR_UNIFICATION.md)

## Future Improvements
- [ ] Telegram/Discord alerts when signals are detected or positions are opened
