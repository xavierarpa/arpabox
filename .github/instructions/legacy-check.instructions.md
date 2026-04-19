---
name: 'Legacy Check on Bug Fix'
description: 'When fixing bugs in packages/, check legacy/ Python code for how it was previously solved.'
applyTo: 'packages/**'
---

# Legacy Check — Bug Fix Context

## When to Activate

When fixing, debugging, or patching any bug in `packages/` — or when you encounter unexpected behavior during development.

## Workflow

1. **Identify the module** involved (box detection, signals, execution, backtest, etc.).
2. **Search `legacy/`** for the equivalent Python implementation. Key paths:
   - `legacy/core/strategy/` — box engine, bubble engine, signals, structure
   - `legacy/core/execution/` — order management, position sizing, SL/TP
   - `legacy/core/backtest/` — backtesting logic
   - `legacy/tools/` — pine2js, pine2mq5, pine2py, pines2pine
3. **Read the relevant file(s)** and compare with the current TS implementation.
4. **Apply the fix** informed by both legacy behavior and current conventions.

## Rules

- **Do not blindly copy** — adapt Python logic to TS/JS patterns.
- **Mention the legacy reference** when it provides useful context.
- **Skip** if the bug is clearly in new code with no legacy equivalent (Angular, Hono, CLI).
- **If legacy has the same bug**, note it — don't replicate broken logic.
