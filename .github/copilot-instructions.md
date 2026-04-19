# ArpaBox — Copilot Instructions

## Project
ArpaBox is a multi-platform automated trading system (eToro, MetaTrader 5, TradingView) with a proprietary strategy based on consolidation box detection, bubbles, and market structure.

## Architecture
- **Shared core** in `packages/core/` (`@arpabox/core`) — strategy, execution, backtest, logging, data, config
- **Tools** in `packages/tools/` (`@arpabox/tools`) — pine-lib, pine2js, pine2mq5, pines2pine
- **Platforms** in `packages/{etoro,tradingview,metatrader5}/` — each with platform-specific client, execution, backtest
- **CLI** in `cli/` (`@arpabox/cli`) — Commander + Inquirer interactive wizard
- **Cockpit backend** in `cockpit/backend/` — Hono server (Node.js)
- **Cockpit frontend** in `cockpit/frontend/` — Angular 21 SPA
- **Indicators** in `scripts/pines/` — Pine Script (source of truth), transpiled JS, generated MQL5
- **Platform config** in `scripts/platforms/{etoro,metatrader5}/config/` — .env, instruments.json, parameters.json
- **MT5 bridge** in `scripts/platforms/metatrader5/bridge/` — Python FastAPI micro-service (MT5 SDK requires Python)
- **Logs** in `logs/` — structured JSONs by platform and environment (backtest/demo/real)
- **Legacy** in `legacy/` — original Python source (read-only reference)
- **Documentation** in `docs/` — theory, migration docs, screenshots

## Strategy Engines (`packages/core/src/strategy/`)
- **BoxEngine** — Detects swings, builds boxes (BUILDING → CONFIRMED → BROKEN), calculates Fibonacci (0.5, 0.618, 0.764)
- **BubbleEngine** — Micro-boxes with lock-break mechanics for trends
- **StructureEngine** — ZigZag over pivots (HH/HL/LH/LL), boxes by structural breakouts
- **Signals** — Signal A (50% retracement + pin bar), Signal B (breakout)

## Code Conventions

### TypeScript (primary language)
- TypeScript 5.7+, ES2022 target, Node16 module resolution
- Zod for config validation
- Inter-package linking via `"@arpabox/core": "file:../core"` in package.json
- Names in English, comments in English
- `*ManagerBase` classes in `execution/` are abstract; each platform implements them

### Python (MT5 bridge only)
- Python 3.11+, used only for `scripts/platforms/metatrader5/bridge/`
- FastAPI + MetaTrader5 SDK

### MQL5
- `ArpaBox_` prefix on all files
- MAGIC_NUMBER = 202604 shared between EA and TS bot
- Use `datetime` and `MqlRates` for candles, not raw arrays

### Pine Script
- Use `//` for sections and `// ─── SECTION ───` as visual separator
- Input variables at the top of the script

## Trading
- Maximum risk 1% of capital per trade
- Only trade during London (09:00-10:00 UTC) and New York (15:30-16:30 UTC) sessions
- SL at box extreme, open TP with trailing
- Fragmented entries at Fibonacci levels: 0.5, 0.618, 0.764
- MA500 as macro trend filter

## Useful Commands
- CLI Wizard: `arpabox` (interactive menu)
- Cockpit: `cd cockpit/backend && npm run dev` + `cd cockpit/frontend && npm start`
- Pine tools: `arpabox tools` or `npx pine2js convert ...`
- MT5 Deploy: use the "Deploy to MT5" task in VS Code
