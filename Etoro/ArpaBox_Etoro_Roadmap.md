# ArpaBox × eToro API — Roadmap del Agente Autónomo

> Visión: un agente local que analiza el mercado con la teoría ArpaBox, opera de forma autónoma, y genera logs detallados para análisis y mejora continua.

---

## Arquitectura General

```
┌─────────────────────────────────────────────────────────────────┐
│                      ArpaBox Agent (Local)                      │
│                                                                 │
│  ┌──────────┐  ┌──────────────┐  ┌──────────┐  ┌────────────┐  │
│  │ Scheduler│→ │ Data Engine  │→ │ Strategy │→ │ Execution  │  │
│  │ (cron)   │  │ (market data)│  │ (ArpaBox)│  │ (orders)   │  │
│  └──────────┘  └──────────────┘  └──────────┘  └────────────┘  │
│       │              │                │               │         │
│       ▼              ▼                ▼               ▼         │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │                    Logger / Auditor                        │  │
│  │  (cada decisión, señal, orden, error → log persistente)   │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
         │                    │                     │
         ▼                    ▼                     ▼
   ┌──────────┐      ┌──────────────┐      ┌──────────────┐
   │ Backtest │      │  Demo (API)  │      │  Real (API)  │
   │ (local)  │      │  /demo/...   │      │  /real/...   │
   └──────────┘      └──────────────┘      └──────────────┘
```

---

## Fases de Desarrollo

### Fase 0 — Infraestructura Base
> Fundamento técnico sobre el que se construye todo.

| # | Tarea | Detalle |
|---|-------|---------|
| 0.1 | Estructura del proyecto | Crear carpetas: `agent/`, `backtest/`, `logs/`, `config/`, `lib/` |
| 0.2 | Configuración y secretos | Archivo `.env` para `ETORO_API_KEY`, `ETORO_USER_KEY_DEMO`, `ETORO_USER_KEY_REAL`. Nunca en código. |
| 0.3 | Cliente eToro API | Clase `EtoroClient` que encapsula autenticación, headers (`x-request-id`, `x-api-key`, `x-user-key`), rate limiting (60 GET/min, 20 POST/min), y retry con backoff exponencial |
| 0.4 | Cliente WebSocket | Clase `EtoroWS` para conexión a `wss://ws.etoro.com/ws`, autenticación, suscripción a topics (`instrument:<id>`, `private`), reconexión automática |
| 0.5 | Mapeo de instrumentos | Script para resolver símbolos → `instrumentId` via `/market-data/search` y cachear localmente (los IDs son inmutables) |
| 0.6 | Sistema de logging | Logger estructurado (JSON lines) con niveles: `SIGNAL`, `ORDER`, `FILL`, `SL_MOVE`, `CLOSE`, `ERROR`, `ANALYSIS` |

**Stack recomendado:** Python 3.11+ / `httpx` (async HTTP) / `websockets` (WS) / `pydantic` (modelos) / `sqlite` o JSON lines (logs)

---

### Fase 1 — Motor de Análisis ArpaBox (Offline)
> Traducir la teoría ArpaBox a código ejecutable. Sin conexión a eToro todavía.

| # | Tarea | Módulo ArpaBox | Detalle |
|---|-------|----------------|---------|
| 1.1 | MA500 | `calculate_MA500()` | SMA de 500 periodos sobre datos OHLCV |
| 1.2 | Detector de tendencia | `get_trend()` | Precio vs MA500 + estructura HH/HL o LH/LL |
| 1.3 | Constructor de cajas | `build_box()` | Swing detection → Box{top, bottom, mid50, fib618, fib764} |
| 1.4 | Box Engine completo | `BoxEngine` | Máquina de estados: BUILDING → CONFIRMED → BROKEN. Incluye confirm_ratio, breakout_buffer, max_build_bars |
| 1.5 | Bubble Engine | `BubbleEngine` | Sub-cajas fractales dentro de caja principal (lookback=1, más reactivo) |
| 1.6 | Structure Engine | `StructureEngine` | ZigZag + clasificación HH/HL/LH/LL + cajas por breakout estructural |
| 1.7 | Detector de rechazo | `detect_rejection()` | Pin bar, envolvente, mecha larga. En zona 50%/618/764 |
| 1.8 | Señal A | `detect_signal_A()` | Retroceso al 50% + rechazo confirmado |
| 1.9 | Señal B | `detect_signal_B()` | Ruptura de caja + cruce MA500 simultáneo |
| 1.10 | Calculadora de riesgo | `calculate_lot_size()` | 1% del capital / (SL puntos × valor por punto) |
| 1.11 | Entradas fragmentadas | `build_fragmented_entries()` | 3 órdenes en 0.5 / 0.618 / 0.764 dividiendo el 1% |
| 1.12 | Filtro de horario | `is_valid_session()` | Solo Londres 09:00–10:00 y NY 15:30–16:30 |
| 1.13 | Filtro de invalidación | `check_invalidation()` | Cierre más allá de 0.764, cruce MA500 en contra, spread anormal |
| 1.14 | Motor principal | `run_detector()` | Orquesta todos los módulos: 4H tendencia → 1H caja → 15M confirmación |

---

### Fase 2 — Backtesting
> Probar la estrategia con datos históricos antes de arriesgar nada.

| # | Tarea | Detalle |
|---|-------|---------|
| 2.1 | Descarga de datos históricos | `GET /market-data/instruments/{id}/history/candles/{direction}/{interval}/{count}` — Descargar velas 4H, 1H, 15M para los instrumentos objetivo |
| 2.2 | Motor de backtesting | Simular `run_detector()` barra a barra sobre datos históricos. Respetar el lookback (no mirar adelante). |
| 2.3 | Simulación de ejecución | Ejecutar órdenes virtuales: market open, limit orders (fragmentadas), SL, TP, trailing SL a BE |
| 2.4 | Tracking de posiciones | Gestionar estado: orden pendiente → posición abierta → SL movido a BE → cierre parcial/total |
| 2.5 | Métricas de rendimiento | Win rate, profit factor, max drawdown, Sharpe, Sortino, media R:R, distribución de resultados |
| 2.6 | Kelly fraccionario | Calcular $f^* = \frac{W \cdot b - (1-W)}{b}$ donde $W$ = win rate, $b$ = avg win/avg loss. Usar fracción (¼ Kelly) |
| 2.7 | Simulación Monte Carlo | 10,000 permutaciones de la secuencia de trades para estimar distribución de equity curves y risk of ruin |
| 2.8 | Generación de reportes | Exportar: equity curve, drawdown chart, tabla de trades, heatmap por hora/día, stats globales |
| 2.9 | Optimización de parámetros | Grid search sobre: swing_lookback, confirm_ratio, horarios, niveles fib. Evitar overfitting con walk-forward |

**Datos disponibles via API:**
- Velas OHLCV: intervalos desde 1 minuto hasta 1 semana
- Precios de cierre históricos de todos los instrumentos
- Tipos de instrumentos, exchanges, industrias para filtrado

---

### Fase 3 — Modo Demo (Paper Trading en Vivo)
> Conectar el agente a la cuenta Demo de eToro. Dinero virtual, mercado real.

| # | Tarea | Endpoint eToro | Detalle |
|---|-------|----------------|---------|
| 3.1 | Identidad | `GET /me` | Obtener GCID, Demo CID para confirmar conexión |
| 3.2 | Feed de precios en vivo | WebSocket `instrument:<id>` | Suscribirse a instrumentos objetivo. Recibir bid/ask/last en tiempo real |
| 3.3 | Portfolio actual | `GET /trading/info/demo/portfolio` | Leer posiciones abiertas, órdenes pendientes, balances al iniciar |
| 3.4 | PnL en vivo | `GET /trading/info/demo/pnl` | Credit, posiciones, mirrors, órdenes — para calcular Available Cash y Equity |
| 3.5 | Abrir por monto | `POST /trading/execution/demo/market-open-orders/by-amount` | `{InstrumentId, Amount, Leverage, IsBuy, StopLossRate, TakeProfitRate}` |
| 3.6 | Abrir por unidades | `POST /trading/execution/demo/market-open-orders/by-units` | Para control exacto de volumen (entradas fragmentadas) |
| 3.7 | Órdenes limit | `POST /trading/execution/demo/limit-orders` | Market-if-touched para entradas en 0.5/0.618/0.764 |
| 3.8 | Cerrar posición | `POST /trading/execution/demo/market-close-orders/positions/{positionId}` | Cierre total (UnitsToDeduct=null) o parcial |
| 3.9 | Cancelar órdenes | `DELETE /trading/execution/demo/limit-orders/{orderId}` | Cancelar cuando se invalida señal (cierre > 0.764) |
| 3.10 | Detalle de orden | `GET /trading/info/demo/orders/{orderId}` | Verificar ejecución, obtener positionId post-fill |
| 3.11 | Notificaciones en vivo | WebSocket `private` | Recibir confirmaciones de ejecución, cambios de posición, errores |
| 3.12 | Ciclo del agente | Loop principal | Cada X minutos: actualizar velas → correr análisis → generar señales → ejecutar/gestionar órdenes |
| 3.13 | Gestión de SL | Trailing logic | Mover SL a breakeven cuando el precio avanza. Mover a extremo de nueva caja |

**Rate limits a respetar:**
- Lectura (GET): máx 60/min
- Ejecución (POST/DELETE): máx 20/min
- Cachear datos que no cambian (instrumentIds, exchanges)

---

### Fase 4 — Sistema de Logging y Auditoría
> Registro detallado de cada decisión para análisis post-mortem.

| # | Componente | Campos | Propósito |
|---|------------|--------|-----------|
| 4.1 | Log de Análisis | `timestamp, instrument, timeframe, trend, ma500_value, ma500_vs_price, box{top,bottom,mid50}, phase, bubbles_count` | Qué vio el agente en cada ciclo de análisis |
| 4.2 | Log de Señales | `timestamp, instrument, signal_type(A/B), direction, entry_price, sl_price, box_range, fib_levels, rejection_type, confidence_score` | Señales detectadas (ejecutadas o no) |
| 4.3 | Log de Órdenes | `timestamp, instrument, order_id, order_type(market/limit), direction, amount, units, leverage, sl, tp, status(sent/filled/cancelled/rejected), etoro_response` | Cada orden enviada a eToro |
| 4.4 | Log de Posiciones | `timestamp, position_id, instrument, direction, open_price, current_price, unrealized_pnl, sl_current, sl_moves[], duration, close_price, close_reason(sl/tp/manual/trailing)` | Vida completa de cada posición |
| 4.5 | Log de Invalidaciones | `timestamp, instrument, reason(cierre_764/ma_cross/spread/noticia), orders_cancelled[], context` | Por qué se canceló una oportunidad |
| 4.6 | Log de Estado | `timestamp, equity, available_cash, total_invested, open_positions_count, daily_pnl, drawdown_current, drawdown_max` | Foto del estado de la cuenta cada ciclo |
| 4.7 | Log de Errores | `timestamp, module, error_type, message, stack_trace, retry_count, resolved` | Fallos técnicos (API, conexión, datos) |

### Formato de almacenamiento

```
logs/
├── analysis/
│   └── 2026-04-04_analysis.jsonl       ← 1 línea JSON por ciclo de análisis
├── signals/
│   └── 2026-04-04_signals.jsonl        ← 1 línea por señal detectada
├── orders/
│   └── 2026-04-04_orders.jsonl         ← 1 línea por orden
├── positions/
│   └── 2026-04-04_positions.jsonl      ← 1 línea por evento de posición
├── state/
│   └── 2026-04-04_state.jsonl          ← snapshots periódicos de la cuenta
├── errors/
│   └── 2026-04-04_errors.jsonl
└── summary/
    └── 2026-W14_weekly_summary.json    ← resumen semanal auto-generado
```

### Dashboard de análisis (futuro)

Usando los logs se podrá generar:
- **Equity curve** → evolución del capital en el tiempo
- **Heatmap de performance** → por hora, por día de la semana, por instrumento
- **Análisis de señales** → win rate por tipo de señal (A vs B), por zona fib (0.5 vs 0.618 vs 0.764)
- **Distribución de R:R** → histograma de risk-reward realizados
- **Drawdown tracker** → máximo drawdown, duración, recuperación
- **Razones de pérdida** → categorizar SL hits: ¿tendencia mal leída? ¿caja débil? ¿horario malo?
- **Comparativa Demo vs Real** → mismas señales, ¿mismo resultado?

---

### Fase 5 — Modo Real
> Solo después de resultados consistentes en Demo.

| # | Tarea | Detalle |
|---|-------|---------|
| 5.1 | API Key Real | Generar key con permiso Write en eToro Settings > Trading > API Key Management |
| 5.2 | Mismos endpoints sin `/demo/` | `POST /trading/execution/market-open-orders/by-amount` etc. |
| 5.3 | PnL Real | `GET /trading/info/real/pnl` |
| 5.4 | Portfolio Real | `GET /trading/info/portfolio` |
| 5.5 | Historial de trades | `GET /trading/info/trade/history` |
| 5.6 | Safeguards adicionales | Límite diario de pérdida (ej: 3% → pausar agente 24h), máx operaciones/día, confirmación para órdenes grandes |
| 5.7 | Logs separados | Mismo sistema de logging pero en carpeta `logs/real/` vs `logs/demo/` |
| 5.8 | Modo shadow (opcional) | Correr agente real en paralelo con demo: mismas señales, comparar ejecuciones |

**Criterios para activar Real:**
- Mínimo 100 trades en Demo
- Win rate ≥ 55% sostenido
- Profit factor > 1.5
- Max drawdown < 10%
- Al menos 4 semanas de operación continua
- Monte Carlo: risk of ruin < 1% con el sizing usado

---

### Fase 6 — Agent Portfolios (Avanzado)
> Portfolios autónomos aislados para diferentes estrategias.

| # | Tarea | Endpoint | Detalle |
|---|-------|----------|---------|
| 6.1 | Crear Agent Portfolio | `POST /agent-portfolios` | Balance virtual dedicado. `investmentAmountInUsd` se descuenta de tu cuenta real para copy-trade |
| 6.2 | Token por estrategia | `POST /agent-portfolios/{id}/user-tokens` | Cada variante de ArpaBox puede tener su propio token y portfolio |
| 6.3 | Monitorizar portfolios | `GET /agent-portfolios` | Ver todos los sub-portfolios activos, sus balances, posiciones |
| 6.4 | Eliminar estrategia | `DELETE /agent-portfolios/{id}` | Revoca tokens, para mirror, limpia |

**Casos de uso:**
- Portfolio "ArpaBox Conservative" → solo Señal A, solo 0.5, solo indices
- Portfolio "ArpaBox Aggressive" → fragmentada completa, crypto + forex
- Portfolio "ArpaBox Gold" → solo XAUUSD con parámetros optimizados
- Comparar rendimiento entre variantes con logs separados

---

### Fase 7 — Watchlists Automatizadas
> Sincronizar señales ArpaBox con watchlists de eToro.

| # | Tarea | Endpoint | Detalle |
|---|-------|----------|---------|
| 7.1 | Crear watchlist | `POST /watchlists?name=ArpaBox Signals` | Una por tipo: "ArpaBox Active", "ArpaBox Watchlist" |
| 7.2 | Poblar con instrumentos activos | `POST /watchlists/{id}/items` | Añadir instrumentos donde hay señal activa |
| 7.3 | Limpiar señales expiradas | `DELETE /watchlists/{id}/items` | Quitar instrumentos cuya señal ya expiró o se invalidó |
| 7.4 | Sync periódico | Cada ciclo del agente | Actualizar watchlist reflejando el estado actual de señales |

---

## Flujo del Agente (Ciclo Principal)

```
CADA 5 MINUTOS (configurable):
│
├─ 1. ¿Estamos en horario válido? (09:00-10:00 LDN / 15:30-16:30 NY)
│     NO → log "fuera de horario", solo monitorizar posiciones abiertas
│     SÍ → continuar
│
├─ 2. Para cada instrumento en la lista de vigilancia:
│     │
│     ├─ 2.1 Obtener velas 4H (últimas 600 para MA500)
│     │       GET /market-data/instruments/{id}/history/candles/...
│     │
│     ├─ 2.2 Calcular MA500 → determinar tendencia
│     │       Si UNDEFINED → log + skip instrumento
│     │
│     ├─ 2.3 Obtener velas 1H → construir Box Engine
│     │       Identificar caja activa, fase, niveles
│     │
│     ├─ 2.4 Obtener velas 15M → buscar señal de rechazo
│     │       Señal A (retroceso 50%) o Señal B (ruptura + MA cross)
│     │
│     ├─ 2.5 Si hay señal válida:
│     │       ├─ Calcular SL (extremo caja) y lotaje (1% capital)
│     │       ├─ Verificar Available Cash suficiente
│     │       ├─ Enviar orden(es) → log ORDER
│     │       └─ Registrar señal → log SIGNAL
│     │
│     └─ 2.6 Si hay señal pero invalidación activa:
│             ├─ Cancelar órdenes pendientes
│             └─ Log INVALIDATION
│
├─ 3. Gestión de posiciones abiertas:
│     │
│     ├─ 3.1 Para cada posición abierta:
│     │       ├─ ¿Precio avanzó? → Mover SL a breakeven → log SL_MOVE
│     │       ├─ ¿Nueva caja formada? → Mover SL a extremo de nueva caja
│     │       └─ ¿SL tocado / TP tocado? → log CLOSE con razón
│     │
│     └─ 3.2 Verificar regla de máx 3 operaciones/día
│
├─ 4. Snapshot de estado:
│     ├─ GET /trading/info/{env}/pnl → calcular equity, cash, PnL
│     ├─ Log STATE
│     └─ Si drawdown > 3% diario → PAUSAR agente 24h
│
└─ 5. Fin de ciclo → esperar próximo tick
```

---

## Instrumentos Objetivo (Sugeridos)

Resolver via `GET /market-data/search?internalSymbolFull=SYMBOL`:

| Símbolo | Tipo | Por qué |
|---------|------|---------|
| XAUUSD | Commodity | Alta liquidez, respeta bien niveles técnicos |
| BTCUSD | Crypto | Volátil, buen R:R, mercado 24/7 (ajustar horarios) |
| ETHUSD | Crypto | Idem BTC |
| EURUSD | Forex | Par más líquido del mundo |
| GBPUSD | Forex | Volátil en sesión Londres |
| US500 | Index | S&P 500, tendencia clara |
| NAS100 | Index | Nasdaq, momentum tech |

---

## Estructura Final del Proyecto

```
arpabox/
├── Etoro/
│   ├── ArpaBox_Etoro_Roadmap.md          ← este archivo
│   ├── agent/
│   │   ├── __init__.py
│   │   ├── main.py                       ← entry point del agente
│   │   ├── scheduler.py                  ← loop principal + cron
│   │   ├── config.py                     ← carga .env + parámetros
│   │   └── safeguards.py                 ← límites diarios, pausas
│   ├── lib/
│   │   ├── etoro_client.py               ← HTTP client (REST API)
│   │   ├── etoro_ws.py                   ← WebSocket client
│   │   ├── instrument_cache.py           ← mapeo symbol → instrumentId
│   │   └── rate_limiter.py               ← 60 GET/min, 20 POST/min
│   ├── strategy/
│   │   ├── ma500.py                      ← cálculo MA500
│   │   ├── trend.py                      ← detección de tendencia
│   │   ├── box_engine.py                 ← constructor de cajas (completo)
│   │   ├── bubble_engine.py              ← sub-cajas fractales
│   │   ├── structure_engine.py           ← zigzag + structure boxes
│   │   ├── rejection.py                  ← detección de rechazo
│   │   ├── signals.py                    ← señal A + señal B
│   │   ├── risk.py                       ← lotaje, fragmentación, Kelly
│   │   ├── session_filter.py             ← filtro de horario
│   │   └── invalidation.py              ← reglas de cancelación
│   ├── execution/
│   │   ├── order_manager.py              ← envío/cancelación de órdenes
│   │   ├── position_manager.py           ← trailing SL, gestión activa
│   │   └── portfolio_tracker.py          ← equity, cash, PnL
│   ├── backtest/
│   │   ├── data_downloader.py            ← descarga velas históricas
│   │   ├── engine.py                     ← simulador barra a barra
│   │   ├── metrics.py                    ← win rate, sharpe, drawdown...
│   │   ├── monte_carlo.py                ← simulación de risk of ruin
│   │   └── report.py                     ← generación de reportes
│   ├── logging/
│   │   ├── logger.py                     ← logger estructurado (JSONL)
│   │   ├── schemas.py                    ← pydantic models para cada log
│   │   └── summary.py                    ← generador de resúmenes
│   ├── config/
│   │   ├── instruments.json              ← cache de instrumentId mapeados
│   │   ├── parameters.json               ← parámetros de estrategia
│   │   └── .env.example                  ← template de variables de entorno
│   └── logs/
│       ├── demo/
│       │   ├── analysis/
│       │   ├── signals/
│       │   ├── orders/
│       │   ├── positions/
│       │   ├── state/
│       │   ├── errors/
│       │   └── summary/
│       ├── real/
│       │   └── (misma estructura)
│       └── backtest/
│           └── (reportes de backtesting)
```

---

## Endpoints eToro Utilizados (Referencia Rápida)

### Autenticación
```
Headers requeridos en TODOS los requests:
  x-request-id: <UUID único>
  x-api-key:    <tu API key>
  x-user-key:   <tu User key (demo o real)>
```

### Market Data (lectura, 60 req/min)
```
GET /market-data/search?internalSymbolFull={symbol}
GET /market-data/instruments?instrumentIds={id1,id2}
GET /market-data/instruments/rates?instrumentIds={id1,id2}
GET /market-data/instruments/{id}/history/candles/{dir}/{interval}/{count}
GET /market-data/instruments/history/closing-price
GET /market-data/instrument-types
GET /market-data/exchanges
```

### Trading Demo (ejecución, 20 req/min)
```
POST   /trading/execution/demo/market-open-orders/by-amount
POST   /trading/execution/demo/market-open-orders/by-units
POST   /trading/execution/demo/market-close-orders/positions/{positionId}
POST   /trading/execution/demo/limit-orders
DELETE /trading/execution/demo/limit-orders/{orderId}
DELETE /trading/execution/demo/market-open-orders/{orderId}
DELETE /trading/execution/demo/market-close-orders/{orderId}
```

### Trading Real (ejecución, 20 req/min)
```
POST   /trading/execution/market-open-orders/by-amount
POST   /trading/execution/market-open-orders/by-units
POST   /trading/execution/market-close-orders/positions/{positionId}
POST   /trading/execution/limit-orders
DELETE /trading/execution/limit-orders/{orderId}
DELETE /trading/execution/market-open-orders/{orderId}
DELETE /trading/execution/market-close-orders/{orderId}
```

### Info de Cuenta
```
GET /me
GET /trading/info/demo/pnl
GET /trading/info/real/pnl
GET /trading/info/demo/portfolio
GET /trading/info/portfolio
GET /trading/info/demo/orders/{orderId}
GET /trading/info/real/orders/{orderId}
GET /trading/info/trade/history
```

### Agent Portfolios
```
GET    /agent-portfolios
POST   /agent-portfolios
DELETE /agent-portfolios/{id}
POST   /agent-portfolios/{id}/user-tokens
PATCH  /agent-portfolios/{id}/user-tokens/{tokenId}
DELETE /agent-portfolios/{id}/user-tokens/{tokenId}
```

### Watchlists
```
GET    /watchlists
POST   /watchlists?name={name}
DELETE /watchlists/{id}
POST   /watchlists/{id}/items        (body: [instrumentId1, instrumentId2])
DELETE /watchlists/{id}/items
GET    /market-recommendations/{count}
```

### WebSocket
```
URL: wss://ws.etoro.com/ws

Autenticación:
  {operation: "Authenticate", data: {userKey, apiKey}}

Suscribir precios:
  {operation: "Subscribe", data: {topics: ["instrument:100000"], snapshot: false}}

Suscribir transacciones privadas:
  {operation: "Subscribe", data: {topics: ["private"], snapshot: true}}
```

---

## Fórmulas Clave del Agente

### Available Cash
$$\text{Cash} = \text{credit} - \left(\sum_{\substack{o \in \text{ordersForOpen} \\ o.\text{mirrorID} = 0}} o.\text{amount} + \sum_{o \in \text{orders}} o.\text{amount}\right)$$

### Equity
$$\text{Equity} = \text{Cash} + \text{TotalInvested} + \text{UnrealizedPnL}$$

### Lotaje (risk 1%)
$$\text{Lots} = \frac{\text{Capital} \times 0.01}{\text{SL}_{\text{puntos}} \times \text{ValorPorPunto}}$$

### Kelly Fraccionario
$$f^* = \frac{W \cdot b - (1 - W)}{b}, \quad \text{usar } \frac{f^*}{4} \text{ en práctica}$$

### Señal de Entrada (Señal A, BUY)
$$\text{Enter} \iff \begin{cases} P_t > \text{MA}_{500}(t) \\ P_t \in [F_{764}, M_{50}] \\ R(P_t) = 1 \\ t \in \mathcal{T}_{\text{liquid}} \end{cases}$$

---

## Prioridades de Implementación

```
[1] ████████████████████ Fase 0: Infraestructura    → PRIMERO
[2] ████████████████████ Fase 1: Motor ArpaBox       → CORE
[3] ████████████████     Fase 2: Backtesting          → VALIDAR
[4] ████████████████     Fase 4: Logging              → EN PARALELO con 2-3
[5] ████████████         Fase 3: Demo                  → PROBAR EN VIVO
[6] ████████             Fase 5: Real                   → SOLO SI DEMO OK
[7] ████                 Fase 6: Agent Portfolios        → AVANZADO
[8] ████                 Fase 7: Watchlists              → NICE TO HAVE
```

---

> **Siguiente paso:** Empezar por Fase 0 (infraestructura) + Fase 1 (motor de análisis). El motor es independiente de eToro y se puede testear offline con datos descargados o hardcodeados.
