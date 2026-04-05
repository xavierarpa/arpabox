# ArpaBox — MetaTrader 5 Platform

Plataforma de trading autónomo para MetaTrader 5 usando la estrategia ArpaBox.

## Requisitos

- **Windows** (MT5 sólo funciona en Windows o Wine)
- **MetaTrader 5 Terminal** instalado y configurado con una cuenta (demo o real)
- **Python 3.11+**
- Dependencias: `pip install -r requirements.txt`

## Configuración

1. Copia `config/.env.example` a `config/.env` y rellena tus credenciales:

```
MT5_ACCOUNT=12345678
MT5_PASSWORD=tu_password
MT5_SERVER=MetaQuotes-Demo
MT5_PATH=C:\Program Files\MetaTrader 5\terminal64.exe
```

2. Ajusta `config/parameters.json` según tu preferencia de riesgo y horarios.

3. Revisa `config/instruments.json` — los símbolos deben coincidir con los disponibles en tu broker MT5.

## Uso

Desde la raíz de `Platforms/MetaTrader 5/`:

```bash
# Bot determinístico (sin LLM)
python -m tools bot backtest               # Backtest offline
python -m tools bot backtest --period FourHours --count 2000
python -m tools bot demo                   # Demo con ejecución real
python -m tools bot real                   # Real ⚠️ dinero real

# Agent con LLM (requiere Ollama u OpenAI-compatible corriendo)
python -m tools agent analyze              # Solo analiza, no opera
python -m tools agent backtest             # Backtest + comentario LLM
python -m tools agent demo                 # Demo con veto LLM
python -m tools agent real                 # Real con veto LLM ⚠️
```

### Opciones CLI

| Flag           | Descripción                          | Default        |
|----------------|--------------------------------------|----------------|
| `--period`     | Intervalo de velas (backtest)        | `OneHour`      |
| `--count`      | Número de velas a descargar          | `1000`         |
| `--engine`     | Tipo de engine: box/bubble/structure | parameters.json|
| `--risk-pct`   | Override riesgo % por trade          | parameters.json|
| `--capital`    | Override capital inicial             | parameters.json|
| `--max-trades` | Override max trades por día          | parameters.json|

## Arquitectura

```
tools/
├── main.py           # CLI + ArpaBoxAgent (ciclo autónomo)
├── config.py         # Carga configuración (.env + parameters.json)
├── safeguards.py     # Límites diarios, pause automático
├── scheduler.py      # Loop periódico async
├── llm_bridge.py     # Puente a Ollama/OpenAI para modo agent
├── strategy/         # Lógica ArpaBox pura (sin dependencia de broker)
│   ├── box_engine.py       # Motor de cajas: BUILDING → CONFIRMED → BROKEN
│   ├── bubble_engine.py    # BubbleBox (micro-cajas lock-break)
│   ├── structure_engine.py # ZigZag HH/HL/LH/LL
│   ├── signals.py          # Señal A (50% retrace) y Señal B (breakout)
│   ├── risk.py             # Position sizing (Kelly-based)
│   └── ...
├── execution/        # Capa de ejecución MT5
│   ├── order_manager.py    # Envía órdenes via MT5 API
│   ├── position_manager.py # Gestión SL/TP, trailing, breakeven
│   └── portfolio_tracker.py# Contabilidad PnL
├── lib/
│   └── mt5_client.py       # Wrapper async del paquete MetaTrader5
├── logging_arpa/     # Logging estructurado JSONL
└── backtest/         # Motor de backtest offline + Monte Carlo
```

## Diferencias con Etoro

| Aspecto            | Etoro                      | MetaTrader 5                 |
|--------------------|----------------------------|------------------------------|
| API                | REST + WebSocket           | COM/RPC directo (paquete MT5)|
| Identificadores    | instrumentId numérico      | Símbolo string (XAUUSD)     |
| Órdenes            | HTTP POST                  | `mt5.order_send()`           |
| Candles            | API REST paginada          | `mt5.copy_rates_from_pos()`  |
| Posiciones         | API REST                   | `mt5.positions_get()`        |
| Cierre posición    | Endpoint específico        | Orden opuesta envuelta       |
| SL modification    | HTTP PUT                   | `TRADE_ACTION_SLTP`          |
| Rate limiting      | Necesario (API HTTP)       | No necesario (local)         |

## Logs

Los logs se almacenan en `Logs/MetaTrader5/`:
- `backtest/` — Resultados de backtests con reports en Markdown
- `demo/` — Logs de operación en cuenta demo
- `real/` — Logs de operación en cuenta real

Cada subdirectorio contiene: `analysis/`, `signals/`, `orders/`, `positions/`, `errors/`, `state/`, `summary/`.
