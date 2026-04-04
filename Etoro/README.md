# ArpaBox — Agente de Trading Autónomo para eToro

Bot/agente que implementa la estrategia ArpaBox sobre la API pública de eToro.  
Detecta cajas, señales A/B, gestiona riesgo y ejecuta órdenes de forma autónoma.

---

## Estructura del proyecto

```
Etoro/
├── agent/                 # Punto de entrada y orquestación
│   ├── main.py            # CLI principal (live / backtest / agent)
│   ├── config.py          # Loader de .env + parameters.json
│   ├── llm_bridge.py      # Puente a LLM local (Ollama / OpenAI-compatible)
│   ├── scheduler.py       # Ciclo periódico cada N segundos
│   └── safeguards.py      # Límite diario de pérdida, pausa automática
│
├── strategy/              # Lógica pura de la estrategia ArpaBox
│   ├── ma500.py           # Media Móvil 500
│   ├── trend.py           # Detección de tendencia (HH/HL/LH/LL + MA500)
│   ├── box_engine.py      # Motor de cajas: BUILDING → CONFIRMED → BROKEN
│   ├── bubble_engine.py   # Sub-cajas fractales dentro de cada caja
│   ├── structure_engine.py# ZigZag + clasificación estructural
│   ├── rejection.py       # Pin bar, envolvente, wick rejection
│   ├── signals.py         # Señal A (retroceso 50%) y Señal B (breakout + MA cross)
│   ├── risk.py            # Lotaje al 1% + entradas fragmentadas (0.5/0.618/0.764)
│   ├── session_filter.py  # Solo opera en Londres 09-10 / NY 15:30-16:30
│   └── invalidation.py    # Cancela órdenes si se rompe estructura
│
├── execution/             # Ejecución real contra la API de eToro
│   ├── order_manager.py   # Colocar/cancelar órdenes (market + limit)
│   ├── position_manager.py# Trailing SL, breakeven, cierre
│   └── portfolio_tracker.py# Capital, P&L diario, límites
│
├── backtest/              # Backtesting offline
│   ├── data_downloader.py # Descarga y cachea velas históricas
│   ├── engine.py          # Simulador bar-a-bar
│   ├── metrics.py         # Win rate, Sharpe, Kelly, drawdown, risk of ruin
│   ├── monte_carlo.py     # Simulación Monte Carlo sobre equity
│   └── report.py          # Genera report.md + trades.jsonl + summary.json
│
├── logging_arpa/          # Logging estructurado (JSONL)
│   ├── logger.py          # Writer por categoría y fecha
│   ├── schemas.py         # Schemas Pydantic (analysis, signal, order, position, state, error)
│   └── summary.py         # Resumen diario desde logs
│
├── lib/                   # Infraestructura y clientes API
│   ├── etoro_client.py    # Cliente REST completo (todos los endpoints)
│   ├── etoro_ws.py        # WebSocket con auto-reconnect
│   ├── rate_limiter.py    # Sliding window 60 GET/min, 20 POST/min
│   └── instrument_cache.py# Resuelve symbols → instrumentId
│
├── config/
│   ├── .env.example       # Variables secretas (API keys)
│   ├── instruments.json   # Instrumentos a operar (XAUUSD, BTC, etc.)
│   └── parameters.json    # Parámetros de estrategia, sesiones, agente
│
├── logs/                  # Logs JSONL por entorno (demo/real/backtest)
└── requirements.txt       # Dependencias Python
```

---

## Setup

```bash
cd Etoro
pip install -r requirements.txt

# Copiar y rellenar credenciales
cp config/.env.example config/.env
# Editar config/.env con tus claves de eToro
```

---

## Modalidades de ejecución

### Referencia rápida (copiar y pegar)

```bash
# ─── BACKTEST ────────────────────────────────────────────────
python -m agent.main --backtest                          # 1H, 1000 velas (default)
python -m agent.main --backtest --period FourHours       # Velas de 4H
python -m agent.main --backtest --period OneDay --count 365  # Diario, ~1 año

# ─── BOT DEMO (por defecto) ─────────────────────────────────
python -m agent.main                     # Bot automático en cuenta DEMO

# ─── BOT REAL ────────────────────────────────────────────────
# (cambiar "environment": "real" en config/parameters.json)
python -m agent.main                     # Bot automático en cuenta REAL

# ─── AGENTE LLM (segundo cerebro) ───────────────────────────
python -m agent.main --agent             # LLM analiza señales, NO opera
python -m agent.main --agent --execute   # LLM analiza + opera si aprueba

# ─── AYUDA ───────────────────────────────────────────────────
python -m agent.main --help              # Ver todas las opciones
```

| Comando | ¿Opera? | ¿LLM? | ¿Necesita eToro API? | ¿Necesita Ollama? |
|---------|---------|-------|----------------------|-------------------|
| `--backtest` | No | No | Sí (descarga velas) | No |
| *(sin flags)* | **Sí** (auto) | No | Sí | No |
| `--agent` | **No** | Sí | Sí | **Sí** |
| `--agent --execute` | Sí (si LLM aprueba) | Sí | Sí | **Sí** |

> **Nota:** `--execute` solo funciona junto con `--agent`. Sin `--agent` el bot opera sin consultar ningún LLM.

---

### Detalle de cada modo

#### 1. `backtest` — Backtesting offline

Descarga velas históricas y ejecuta la estrategia bar-a-bar sin tocar dinero real.  
Genera métricas (Sharpe, Kelly, drawdown) + Monte Carlo + reporte markdown.

```bash
python -m agent.main --backtest
python -m agent.main --backtest --period FourHours --count 500
```

Opciones:
- `--period`: `OneMinute`, `FiveMinutes`, `FifteenMinutes`, `ThirtyMinutes`, `OneHour` (default), `FourHours`, `OneDay`, `OneWeek`
- `--count`: Número de velas (máx 1000, default 1000)

Cada ejecución se guarda en su propia carpeta con timestamp:  
`logs/backtest/2026-04-04_1530_OneHour/GOLD.24-7/report.md`  
Los resultados anteriores **nunca se sobreescriben**.

#### 2. `demo` — Bot en cuenta demo (por defecto)

Ejecuta el bot contra la API de eToro en **entorno demo** (dinero ficticio).  
Ciclo cada 5 minutos: analiza tendencia → detecta cajas → busca señales → opera.

```bash
python -m agent.main
# o explícitamente:
# Cambiar "environment": "demo" en config/parameters.json
```

#### 3. `real` — Bot en cuenta real

Misma lógica que demo pero opera con **dinero real**.  
Cambiar en `config/parameters.json`:

```json
{ "agent": { "environment": "real" } }
```

Y asegurarse de que `ETORO_USER_KEY_REAL` está en `.env`.

#### 4. `agent` — Agente LLM (segundo cerebro)

Un LLM local (Ollama, LM Studio, OpenAI-compatible) analiza cada señal como "segundo cerebro".  
**No ejecuta órdenes por defecto** — solo analiza y logea su veredicto.

```bash
# Requiere tener Ollama corriendo: ollama serve
# Y un modelo descargado: ollama pull llama3.1:8b

# Solo análisis (NO opera):
python -m agent.main --agent

# Análisis + ejecuta si el LLM aprueba:
python -m agent.main --agent --execute
```

##### Flujo de decisión

```
┌─────────────────────────────────────────────────┐
│              ArpaBox Bot (ciclo 5min)            │
│  strategy/ → señal A/B detectada                │
│                    │                             │
│                    ▼                             │
│         ┌──────────────────────┐                │
│         │  LLM Bridge (Ollama) │                │
│         │  Evalúa: señal + box │                │
│         │  + trend + contexto  │                │
│         └──────┬───────────────┘                │
│                │                                 │
│     APPROVE    │    VETO     ABSTAIN            │
│         │      │      │        │                │
│  --execute?    │   No opera  conf<50%?          │
│   Sí → Opera   │              Sí → No opera     │
│   No → Solo log│              No → Opera*       │
└─────────────────────────────────────────────────┘
  * Solo con --execute
```

##### Configuración del LLM

En `config/parameters.json`:

```json
{
  "agent": {
    "llm_base_url": "http://localhost:11434",
    "llm_model": "llama3.1:8b"
  }
}
```

Compatible con cualquier API OpenAI-compatible (LM Studio, vLLM, text-generation-webui, etc.).  
El bridge prueba primero la API nativa de Ollama (`/api/chat`) y cae a `/v1/chat/completions`.

##### Ventajas

- El bot sigue siendo determinista — el LLM es un **filtro cualitativo**
- Si el LLM no está disponible en modo `--agent`, el bot avisa y no arranca
- Sin `--agent`, el bot opera exactamente igual que antes (sin LLM)
- Los veredictos se logean en `logs/{env}/info/` para revisión posterior

---

## Parámetros clave

| Parámetro | Valor default | Dónde |
|-----------|---------------|-------|
| Ciclo del bot | 300s (5 min) | `parameters.json → agent.cycle_interval_seconds` |
| Riesgo por trade | 1% del capital | `parameters.json → strategy.risk_pct` |
| Max trades/día | 3 | `parameters.json → strategy.max_trades_per_day` |
| Límite pérdida diaria | 3% | `parameters.json → agent.daily_loss_limit_pct` |
| Sesión Londres | 09:00–10:00 | `parameters.json → sessions` |
| Sesión NY | 15:30–16:30 | `parameters.json → sessions` |
| Entorno | demo | `parameters.json → agent.environment` |
| LLM URL | http://localhost:11434 | `parameters.json → agent.llm_base_url` |
| LLM Modelo | llama3.1:8b | `parameters.json → agent.llm_model` |
| Instrumentos | 7 (XAU, BTC, ETH, EUR, GBP, US500, NAS100) | `instruments.json` |

---

## Logs

Cada ejecución genera logs JSONL en `logs/{environment}/`:

```
logs/demo/
├── analysis/2026-04-04.jsonl   # Snapshot por ciclo: trend, MA500, box
├── signals/2026-04-04.jsonl    # Señales A/B detectadas
├── orders/2026-04-04.jsonl     # Órdenes colocadas/canceladas/rechazadas
├── positions/2026-04-04.jsonl  # SL movido, breakeven, cierre
├── state/2026-04-04.jsonl      # Estado del agente por ciclo
├── errors/2026-04-04.jsonl     # Errores y excepciones
├── info/2026-04-04.jsonl       # Veredictos del LLM y mensajes informativos
└── summary/2026-04-04.jsonl    # Resumen del día
```

Útil para post-mortem, debugging, y como input para el LLM agent.

---

## Dependencias

- **httpx** — cliente HTTP async
- **websockets** — streaming en tiempo real
- **pydantic** — validación de schemas de logs
- **python-dotenv** — carga de secretos
- **numpy** — cálculos numéricos
