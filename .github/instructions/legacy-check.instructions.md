---
name: 'Legacy Check on Bug Fix'
description: >
  ALWAYS ACTIVE when fixing bugs or repairing code. Before implementing a fix,
  check the legacy/ Python codebase for how the same problem was previously solved.
  This provides battle-tested context and prevents reinventing solutions.
applyTo: '**'
---

# Legacy Check — Bug Fix Context

## When to Activate

Every time the user asks to **fix**, **repair**, **debug**, **correct**, or **patch** something — or when you encounter a bug during development.

Trigger keywords: fix, bug, broken, error, wrong, failing, crash, regression, repair, correct, patch, debug, not working, issue.

## Workflow

1. **Identify the module/feature** involved in the bug (e.g., box detection, signal generation, execution, backtest, pivot engine, bubble logic).
2. **Search `legacy/`** for the equivalent Python implementation:
   - `legacy/core/` — strategy, execution, backtest, data, config, logging
   - `legacy/core/strategy/` — box engine, bubble engine, signals, structure
   - `legacy/core/execution/` — order management, position sizing, SL/TP
   - `legacy/core/backtest/` — backtesting logic
   - `legacy/etoro/` — eToro platform specifics
   - `legacy/metatrader5/` — MT5 bridge, config, tools
   - `legacy/pines/py/` — Pine-to-Python transpiled indicators
   - `legacy/tools/` — pine2js, pine2mq5, pine2py, pines2pine
3. **Read the relevant legacy file(s)** to understand how the original Python code handled the same logic.
4. **Compare** the legacy approach with the current TypeScript/JS implementation to identify what diverged or was missed.
5. **Apply the fix** informed by both the legacy solution and current codebase conventions.

## Rules

1. **Do not blindly copy** — the legacy code is Python reference, adapt to current TS/JS patterns and project conventions.
2. **Mention the legacy reference** briefly when it provides useful context (e.g., "Legacy `strategy/box_engine.py` handled this with X approach").
3. **Skip legacy check** if the bug is clearly in new code with no legacy equivalent (e.g., Angular frontend, Hono API routes, CLI wizard).
4. **If legacy has the same bug**, note it — don't replicate broken logic.
5. Keep the check fast — targeted file reads, not full directory scans.
