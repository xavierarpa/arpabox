---
description: 'Despliega indicadores y EAs MQL5 al terminal MetaTrader 5'
agent: agent
tools:
  - run_in_terminal
---

Ejecuta el siguiente comando PowerShell para copiar todos los archivos MQL5 del workspace al terminal MetaTrader 5:

```powershell
$mt5 = "C:\Users\Xavier Arpa\AppData\Roaming\MetaQuotes\Terminal\D0E8209F77C8CF37AD8BF550E51FF075\MQL5"
$src = "C:\Users\Xavier Arpa\dev\arpabox\Indicators\MQL5"
Copy-Item "$src\Indicators\ArpaBox_Indicator_v1.mq5" "$mt5\Indicators\ArpaBox\" -Force
Copy-Item "$src\Indicators\ArpaBox_StructureBoxes_v1.mq5" "$mt5\Indicators\ArpaBox\" -Force
Copy-Item "$src\Experts\ArpaBox_EA_v1.mq5" "$mt5\Experts\ArpaBox\" -Force
Copy-Item "$src\Indicators\Experiment\*.mq5" "$mt5\Indicators\ArpaBox\Experiment\" -Force
Write-Host "All files deployed to MT5"
```

Tras ejecutar, informa al usuario que debe recompilar en MetaEditor (F7) o reiniciar MT5 para que los cambios surtan efecto.
