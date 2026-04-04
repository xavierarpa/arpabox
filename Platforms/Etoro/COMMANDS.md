# ArpaBox — Guía de Comandos

> Ejecutar siempre desde la carpeta `Etoro/`

---

## Sintaxis general

```
python -m tools <modo> <entorno> [opciones]
```

| Modo | Descripción |
|------|-------------|
| `bot` | Bot determinístico (sin LLM) |
| `agent` | Agent con LLM (Ollama) |

| Entorno | Descripción |
|---------|-------------|
| `backtest` | Backtest offline (no toca dinero) |
| `demo` | Opera en cuenta demo |
| `real` | Opera en cuenta real |
| `analyze` | Solo agent: analiza pero NO opera |

---

## Backtest (no toca dinero)

```bash
# Bot — backtest puro, sin LLM
python -m tools bot backtest
python -m tools bot backtest --period FourHours
python -m tools bot backtest --period OneDay --count 1000

# Agent — backtest + análisis LLM de los resultados
python -m tools agent backtest
python -m tools agent backtest --period OneDay --count 1000
```

| Flag | Descripción | Default |
|------|-------------|---------|
| `--period` | Temporalidad de las velas | `OneHour` |
| `--count` | Cuántas velas descargar (máx 1000) | `1000` |

### Periodos disponibles para `--period`

| Valor | Equivalencia | 1000 velas ≈ |
|-------|-------------|--------------|
| `OneMinute` | 1 min | ~17 horas |
| `FiveMinutes` | 5 min | ~3.5 días |
| `FifteenMinutes` | 15 min | ~10 días |
| `ThirtyMinutes` | 30 min | ~21 días |
| `OneHour` | 1 hora | ~42 días |
| `FourHours` | 4 horas | ~167 días |
| `OneDay` | 1 día | ~2.7 años |
| `OneWeek` | 1 semana | ~19 años |

### Dónde se guardan los resultados

Cada ejecución crea su propia carpeta, **nunca se sobreescribe**:

```
Logs/Etoro/backtest/
  2026-04-04_1512_FourHours/
    GOLD.24-7/
      report.md      <- Resumen con métricas
      trades.jsonl   <- Cada trade individual
      summary.json   <- Datos crudos (para scripts)
    BTC/
    EURUSD/
    ...
  2026-04-04_1530_OneHour/
    ...
```

### Ejemplos prácticos

```bash
# Backtest rápido de las últimas ~42 horas en 1H (default)
python -m tools bot backtest

# Últimos ~5.5 meses en 4H
python -m tools bot backtest --period FourHours --count 1000

# Últimos ~2.7 años en velas diarias
python -m tools bot backtest --period OneDay --count 1000

# Backtest con análisis del LLM sobre los resultados
python -m tools agent backtest --period OneDay --count 1000
```

> **Nota MA500:** La estrategia usa MA de 500 periodos, así que necesita al
> menos 501 velas para generar trades. Con `--count 365 --period OneDay`
> no habrá trades porque no hay suficientes velas. Usa `--count 1000`.

---

## Bot automático

```bash
# Demo — dinero ficticio
python -m tools bot demo

# Real — dinero real (requiere configurar environment + user_key_real)
# Poner ETORO_USER_KEY_REAL en config/.env
python -m tools bot real
```

El bot cicla cada 5 minutos: tendencia → cajas → señales → opera.
Parar con `Ctrl+C`.

---

## Agente LLM (segundo cerebro)

Requiere [Ollama](https://ollama.com/) corriendo localmente.

```bash
# Preparar (solo la primera vez)
ollama pull llama3.1:8b

# Solo análisis — NO opera, solo logea veredictos
python -m tools agent analyze

# Demo — opera en demo si el LLM aprueba la señal
python -m tools agent demo

# Real — opera en real si el LLM aprueba
python -m tools agent real

# Backtest — backtest normal + análisis LLM de resultados
python -m tools agent backtest --period OneDay
```

| Modo | ¿Opera? | ¿Necesita Ollama? |
|------|---------|-------------------|
| `agent analyze` | No, solo analiza | Sí |
| `agent demo` | Sí, si LLM aprueba | Sí |
| `agent real` | Sí, si LLM aprueba | Sí |
| `agent backtest` | No (backtest + commentary) | Sí |

---

## Configuración

### Archivos

| Archivo | Qué tiene |
|---------|-----------|
| `config/.env` | Claves API (secreto, no commitear) |
| `config/parameters.json` | Parámetros de estrategia, sesiones, agent, backtest |
| `config/instruments.json` | Instrumentos a operar/backtestear |

### Parámetros clave (`config/parameters.json`)

| Parámetro | Default | Descripción |
|-----------|---------|-------------|
| `strategy.risk_pct` | `0.01` | Riesgo por trade (1% del capital) |
| `strategy.max_trades_per_day` | `3` | Máximo trades por día |
| `agent.environment` | `"demo"` | `"demo"` o `"real"` |
| `agent.cycle_interval_seconds` | `300` | Intervalo del bot (5 min) |
| `agent.daily_loss_limit_pct` | `0.03` | Límite pérdida diaria (3%) |
| `agent.llm_model` | `"llama3.1:8b"` | Modelo Ollama para --agent |
| `backtest.initial_capital` | `10000` | Capital inicial para backtest |
| `backtest.monte_carlo_iterations` | `10000` | Iteraciones Monte Carlo |

### Instrumentos (`config/instruments.json`)

```json
{"symbol": "GOLD.24-7", "instrument_id": 559, "alias": "XAUUSD"}
{"symbol": "BTC",        "instrument_id": 100000, "alias": "BTCUSD"}
{"symbol": "EURUSD",     "instrument_id": 1}
{"symbol": "GBPUSD",     "instrument_id": 2}
{"symbol": "SPX500",     "instrument_id": 27, "alias": "US500"}
{"symbol": "NSDQ100",    "instrument_id": 28, "alias": "NAS100"}
```

Para añadir/quitar instrumentos, editar este archivo. Los `symbol` deben coincidir
con los nombres internos de eToro (buscar con la API de search).

---

## Resumen rápido

```
python -m tools --backtest                              # Backtest 1H
python -m tools --backtest --period OneDay --count 1000 # Backtest diario
python -m tools                                          # Bot demo
python -m tools --agent                                  # LLM analiza
python -m tools --agent --execute                        # LLM analiza + opera
python -m tools --help                                   # Ver ayuda
```
