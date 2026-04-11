---
description: 'Deploys MQL5 indicators and EAs to the MetaTrader 5 terminal'
agent: agent
tools:
  - run_in_terminal
---

Run the following PowerShell command to copy all MQL5 files from the workspace to the MetaTrader 5 terminal:

```powershell
$mt5 = "C:\Users\Xavier Arpa\AppData\Roaming\MetaQuotes\Terminal\D0E8209F77C8CF37AD8BF550E51FF075\MQL5"
$src = "C:\Users\Xavier Arpa\dev\arpabox\Scripts\MQL5"
Copy-Item "$src\Indicators\ArpaBox_Indicator.mq5" "$mt5\Indicators\ArpaBox\" -Force
Copy-Item "$src\Experts\ArpaBox_Strategy.mq5" "$mt5\Experts\ArpaBox\" -Force
Write-Host "All files deployed to MT5"
```

After execution, inform the user they must recompile in MetaEditor (F7) or restart MT5 for changes to take effect.
