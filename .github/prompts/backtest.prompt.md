---
description: 'Ejecuta un backtest de ArpaBox y analiza resultados'
agent: agent
tools:
  - run_in_terminal
  - read_file
  - list_dir
---

El usuario quiere ejecutar un backtest. Pregúntale:
1. **Plataforma**: Etoro o TradingView
2. **Engine**: box, bubble o structure
3. **Periodo** (solo Etoro): OneMinute, FiveMinutes, FifteenMinutes, ThirtyMinutes, OneHour, FourHours, OneDay, OneWeek
4. **Count** (solo Etoro): número de velas (max 1000)
5. **Flags extra**: --risk-pct, --capital, --max-trades

## Comandos

**Etoro:**
```
cd scripts/platforms/etoro
python -m tools bot backtest --engine {engine} --period {period} --count {count}
```

**TradingView:**
```
cd scripts/platforms/tradingview
python -m tools.main backtest {SYMBOLS}
```

Tras ejecutar, busca el log generado en `logs/{plataforma}/backtest/` (la carpeta más reciente por timestamp), lee el archivo `REPORT.md` o los JSONs de métricas, y presenta un resumen con:
- Win rate, Sharpe ratio, max drawdown
- Trades totales, ganadores y perdedores
- Equity curve si está disponible
- Recomendaciones de mejora basadas en los resultados
