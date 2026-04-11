---
description: 'Analiza un instrumento financiero con la estrategia ArpaBox'
agent: agent
tools:
  - run_in_terminal
  - read_file
  - metatrader5/*
  - tradingview/*
---

Analiza el instrumento que el usuario indique usando la plataforma TradingView.

```
cd scripts/platforms/tradingview
python -m tools.main analyze {SYMBOLS} --period {period}
```

Si el usuario especifica `--llm`, añade el flag para obtener análisis enriquecido con LLM.

Tras ejecutar, lee los logs generados en `logs/tradingview/` y presenta:
- **Tendencia macro** (MA500): BULLISH / BEARISH / UNDEFINED
- **Cajas activas**: estado, niveles clave, niveles Fibonacci
- **Burbujas**: cadena actual, dirección
- **Estructura**: último patrón (HH/HL/LH/LL), cajas estructurales
- **Señales activas**: tipo (A/B), nivel de entrada, SL, dirección
- **Veredicto**: si hay setup válido para operar y por qué
