# Legacy — Python Reference Code

This folder contains the **original Python source files** preserved as a
functional reference during the Python → TypeScript migration.

**Do NOT modify these files.** They exist solely for comparison and validation.

## Contents

| Legacy path | TS replacement |
|-------------|----------------|
| `core/strategy/trend.py` | `packages/core/src/strategy/trend.ts` |
| `core/strategy/types.py` | `packages/core/src/strategy/types.ts` |
| `core/strategy/signals.py` | `packages/core/src/strategy/signals.ts` |
| `core/strategy/risk.py` | `packages/core/src/strategy/risk.ts` |
| `core/strategy/session_filter.py` | `packages/core/src/strategy/session-filter.ts` |
| `core/config.py` | `packages/core/src/config.ts` |
| `core/execution/base.py` | `packages/core/src/execution/base.ts` |
| `core/logging_arpa/schemas.py` | `packages/core/src/logging/schemas.ts` |
| `core/logging_arpa/logger.py` | `packages/core/src/logging/logger.ts` |
| `core/backtest/types.py` | `packages/core/src/backtest/types.ts` |
| `core/backtest/metrics.py` | `packages/core/src/backtest/metrics.ts` |
| `core/backtest/monte_carlo.py` | `packages/core/src/backtest/monte-carlo.ts` |
| `core/backtest/report.py` | `packages/core/src/backtest/report.ts` |
| `core/backtest/runner.py` | `packages/core/src/backtest/runner.ts` |
| `core/backtest/candle_cache.py` | `packages/core/src/backtest/candle-cache.ts` |
| `core/backtest/candle_parser.py` | `packages/core/src/backtest/candle-parser.ts` |
| `core/analysis.py` | `packages/core/src/analysis.ts` |
| `core/data/yahoo.py` | `packages/core/src/data/yahoo.ts` |
| `tools/pine_lib/` | `packages/tools/src/pine-lib/` |
| `tools/pine2js/` | `packages/tools/src/pine2js/` |
| `tools/pine2mq5/` | `packages/tools/src/pine2mq5/` |
| `tools/pine2py/` | Replaced by `pine2js` — no TS port needed |
| `tools/pines2pine/` | `packages/tools/src/pines2pine/` |
| `cockpit-backend/` | `cockpit/backend/src/` (Hono) |
| `etoro/` | `packages/etoro/src/` |
| `tradingview/` | `packages/tradingview/src/` |
| `metatrader5/` | `packages/metatrader5/src/` + `scripts/platforms/metatrader5/bridge/` (Python micro-service kept) |
| `core/wizard/` | `cli/src/` (TS CLI — Commander + Inquirer) |
| `core/agent.py` | *(not yet migrated)* |
| `core/cli.py` | `cli/src/index.ts` |
| `core/config_loader.py` | `cli/src/config.ts` |
| `core/llm_analyst.py` | *(not yet migrated)* |
| `core/llm_bridge.py` | *(not yet migrated)* |
| `core/safeguards.py` | *(not yet migrated)* |
| `core/scheduler.py` | *(not yet migrated)* |
| `core/execution/portfolio_tracker.py` | *(not yet migrated)* |
| `core/logging_arpa/__init__.py` | `packages/core/src/logging/logger.ts` |
| `core/logging_arpa/summary.py` | *(not yet migrated)* |
| `core/pyproject.toml` | `cli/package.json` + `packages/core/package.json` |
| `etoro/tools/` | `cli/src/commands/backtest.ts` (backtest CLI) |
| `tradingview/tools/` | `cli/src/commands/backtest.ts` |
| `metatrader5/tools/` | `cli/src/commands/backtest.ts` |
| `tools/pyproject.toml` | `packages/tools/package.json` |
