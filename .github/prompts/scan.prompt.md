---
description: 'Genera un resumen de mercado rápido para los instrumentos de la watchlist'
agent: agent
tools:
  - run_in_terminal
  - read_file
---

Ejecuta un escaneo de la watchlist para encontrar señales activas:

```
cd scripts/platforms/tradingview
python -m tools.main scan
```

Presenta los resultados en formato tabla con: símbolo, tendencia, señal activa (si la hay), nivel de entrada y prioridad.

Si el usuario pide filtrar por tendencia, añade `--trend BULLISH` o `--trend BEARISH`.
Si solo quiere ver señales confirmadas, añade `--signals-only`.
