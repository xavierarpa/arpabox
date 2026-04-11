---
description: 'Starts the ArpaBox trading bot as a background process on MT5'
agent: agent
tools:
  - run_in_terminal
  - read_file
---

The user wants to start the autonomous trading bot. This bot runs in an infinite loop (every 5 min by default), analyzes markets within trading sessions, and trades automatically.

## Before Starting

Ask the user:

1. **Platform**: MetaTrader 5 or Etoro
2. **Mode**: `bot` (deterministic, no LLM) or `agent` (with LLM that approves/rejects trades)
3. **Environment**: `demo` or `real`

## Command

Run the bot as a **background** process so it keeps running independently of the chat.

**MetaTrader 5:**
```powershell
cd scripts/platforms/metatrader5
python -m tools {mode} {environment}
```

**Etoro:**
```powershell
cd scripts/platforms/etoro
python -m tools {mode} {environment}
```

## Bot Behavior Once Started

- **Scheduler**: runs a cycle every `cycle_interval_seconds` (default 300s = 5 min)
- **Session filter**: only analyzes/trades within London (09-10 UTC) and NY (15:30-16:30 UTC). Outside session, the cycle runs but does nothing.
- **Safeguards**: if the daily loss limit is reached (3% by default), it auto-pauses for 24h
- **Logs**: everything is recorded in `logs/{platform}/{environment}/`

## After Starting

Inform the user:
- The bot is running in the background
- They can use `/stop-bot` to stop it
- They can use `/bot-status` to verify it's still active
- Logs are generated in real time in the corresponding folder
