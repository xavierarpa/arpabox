---
description: 'Stops the ArpaBox trading bot running in the background'
agent: agent
tools:
  - run_in_terminal
---

The user wants to stop the trading bot running in the background.

## Steps

1. Find active Python processes running the bot: use `Get-Process python* | Select-Object Id, ProcessName, CommandLine` or check active terminals
2. Identify the bot process (look for `-m tools bot` or `-m tools agent` in the command line)
3. Ask the user for confirmation showing which process will be killed
4. Stop the process with `Stop-Process -Id {PID}` or send Ctrl+C to the corresponding terminal

## Alternative

If the bot was launched in a VS Code terminal, simply send the interrupt signal (KeyboardInterrupt) — the bot has a handler that closes positions and disconnects gracefully.
