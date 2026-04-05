# COMMANDS — MetaTrader 5

Referencia rápida de comandos disponibles.

## Bot (determinístico)

```bash
# Backtest con parámetros por defecto
python -m tools bot backtest

# Backtest en 4H con 2000 velas
python -m tools bot backtest --period FourHours --count 2000

# Backtest con engine alternativo
python -m tools bot backtest --engine bubble
python -m tools bot backtest --engine structure

# Backtest con overrides de riesgo
python -m tools bot backtest --risk-pct 0.005 --capital 50000

# Demo (opera en cuenta demo MT5)
python -m tools bot demo

# Real (opera en cuenta real MT5 ⚠️)
python -m tools bot real
```

## Agent (con LLM)

```bash
# Solo analiza (no ejecuta trades)
python -m tools agent analyze

# Backtest + análisis LLM post-run
python -m tools agent backtest

# Demo con supervisión LLM
python -m tools agent demo

# Real con supervisión LLM ⚠️
python -m tools agent real
```

## Períodos disponibles

| CLI value          | MT5 constant           |
|--------------------|------------------------|
| `OneMinute`        | TIMEFRAME_M1          |
| `FiveMinutes`      | TIMEFRAME_M5          |
| `FifteenMinutes`   | TIMEFRAME_M15         |
| `ThirtyMinutes`    | TIMEFRAME_M30         |
| `OneHour`          | TIMEFRAME_H1          |
| `FourHours`        | TIMEFRAME_H4          |
| `OneDay`           | TIMEFRAME_D1          |
| `OneWeek`          | TIMEFRAME_W1          |
