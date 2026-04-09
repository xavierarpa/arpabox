# ArpaBox — Diagrama de Flujos

Visión general de cómo encajan todas las piezas del sistema.

---

## 1. Vista general del ecosistema

```
┌──────────────────────────────────────────────────────────────────────────┐
│                           TÚ (Trader)                                    │
│                                                                          │
│   Ojos en el gráfico          Revisas logs             Configuras        │
│   (TradingView)               (JSONL / resúmenes)      (parameters.json) │
└─────┬──────────────────────────────┬──────────────────────────┬──────────┘
      │                              │                          │
      ▼                              │                          ▼
┌─────────────────┐                  │               ┌────────────────────┐
│   TradingView   │                  │               │  config/           │
│                 │                  │               │  ├─ .env           │
│ Indicador 1:   │                  │               │  ├─ parameters.json│
│  Box Engine    │                  │               │  └─ instruments.json│
│  Bubble Engine │                  │               └────────┬───────────┘
│  MA 500        │                  │                        │
│                 │                  │                        │
│ Indicador 2:   │                  │                        ▼
│  Structure Eng │                  │         ┌──────────────────────────┐
│  ZigZag + HH/  │                  │         │    ArpaBox Agent (bot)   │
│  HL/LH/LL      │                  │         │    python -m agent.main  │
│                 │                  │         └──────────┬───────────────┘
│ (Pine Script    │                  │                    │
│  = visual only) │                  │                    ▼
└─────────────────┘                  │         ┌──────────────────────────┐
                                     │         │     eToro Public API     │
  No hay conexión directa ──────────┘         │  REST + WebSocket        │
  entre TradingView y el bot.                 │  (demo o real)           │
  Son herramientas paralelas.                 └──────────────────────────┘
```

**Punto clave:** TradingView y el Bot son **independientes**. Ambos implementan la misma estrategia ArpaBox pero no se comunican entre sí. TradingView es tu herramienta visual; el bot ejecuta autónomamente.

---

## 2. Flujo del Bot (modo determinista)

```
python -m agent.main
```

```
                         ┌─────────────┐
                         │   INICIO    │
                         └──────┬──────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │  Cargar configuración  │
                    │  .env + parameters +   │
                    │  instruments            │
                    └───────────┬───────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │  Resolver instruments  │
                    │  symbol → instrumentId │
                    │  (eToro API)           │
                    └───────────┬───────────┘
                                │
              ┌─────────────────┼─────────────────┐
              │          CICLO cada 5 min          │
              │                                    │
              │    ┌────────────────────────┐      │
              │    │ ¿Safeguards activos?   │      │
              │    │ (pérdida diaria >3%)   │──Sí──┼──→ Pausar 24h
              │    └──────────┬─────────────┘      │
              │               │ No                 │
              │               ▼                    │
              │    ┌────────────────────────┐      │
              │    │ ¿Sesión activa?        │      │
              │    │ LON 09-10 / NY 15:30-  │──No──┼──→ Esperar
              │    │ 16:30                  │      │
              │    └──────────┬─────────────┘      │
              │               │ Sí                 │
              │               ▼                    │
              │    ┌────────────────────────┐      │
              │    │  Por cada instrumento: │      │
              │    │  XAUUSD, BTC, ETH...   │      │
              │    │                        │      │
              │    │  → Fetch velas 4H + 1H │      │
              │    │  → MA500               │      │
              │    │  → Trend (HH/HL/LH/LL)│      │
              │    │  → Box Engine          │      │
              │    │  → ¿Señal A o B?       │      │
              │    │  → Risk sizing (1%)    │      │
              │    │  → Place order         │      │
              │    └────────────────────────┘      │
              │                                    │
              └────────────────────────────────────┘
```

---

## 3. Flujo del Agente LLM

```
python -m agent.main --agent                # solo análisis
python -m agent.main --agent --execute      # análisis + ejecución
```

```
              ┌────────────────────────────────────┐
              │       MISMO CICLO QUE EL BOT       │
              │                                    │
              │  Fetch velas → MA500 → Trend →     │
              │  Box Engine → Señal A/B detectada  │
              │                                    │
              │         ¿Señal encontrada?         │
              └──────────────┬─────────────────────┘
                             │ Sí
                             ▼
              ┌────────────────────────────────────┐
              │   Construir contexto para LLM:     │
              │                                    │
              │   {symbol, trend, signal_type,     │
              │    direction, entry, sl, box_top,  │
              │    box_bottom, ma500, capital...}   │
              └──────────────┬─────────────────────┘
                             │
                             ▼
              ┌────────────────────────────────────┐
              │         LLM Local (Ollama)         │
              │                                    │
              │   "Eres un analista experto en     │
              │    la estrategia ArpaBox..."        │
              │                                    │
              │   Responde con JSON:               │
              │   {verdict, confidence, reasoning}  │
              └──────────────┬─────────────────────┘
                             │
                 ┌───────────┼───────────┐
                 │           │           │
                 ▼           ▼           ▼
             APPROVE       VETO      ABSTAIN
                 │           │           │
                 │        No opera    conf < 50%?
                 │        (log)       Sí → No opera
                 │                    No ↓
                 ▼                       ▼
          ┌──────────────┐        ┌──────────────┐
          │ --execute ?  │        │ --execute ?  │
          └──────┬───────┘        └──────┬───────┘
            Sí   │   No            Sí   │   No
             │   │    │             │   │    │
             ▼   │    ▼             ▼   │    ▼
          OPERA  │  Solo LOG     OPERA  │  Solo LOG
                 │                      │
                 └──────────────────────┘
```

---

## 4. Flujo de Backtest

```
python -m agent.main --backtest
```

```
┌─────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ eToro API   │────▶│ Descargar velas   │────▶│ Simular bar-a-bar│
│ (histórico) │     │ 1H × 1000 barras │     │ misma estrategia │
└─────────────┘     └──────────────────┘     └────────┬─────────┘
                                                      │
                    ┌─────────────────────────────────┘
                    │
                    ▼
     ┌──────────────────────────────────────────┐
     │           Generar reporte                 │
     │                                           │
     │  ├─ trades.jsonl     (cada trade)        │
     │  ├─ summary.json     (métricas globales) │
     │  │   Win rate, Sharpe, Kelly, drawdown,  │
     │  │   risk of ruin, profit factor          │
     │  ├─ report.md        (resumen legible)   │
     │  └─ Monte Carlo      (10K simulaciones)  │
     │                                           │
     │  Salida: logs/backtest/{SYMBOL}/          │
     └──────────────────────────────────────────┘
```

---

## 5. Flujo de datos del sistema completo

```
┌─────────────────────────────────────────────────────────────────────────┐
│                                                                         │
│  eToro Public API                                                       │
│  ════════════════                                                       │
│                                                                         │
│  REST: https://public-api.etoro.com/api/v1                              │
│  ├── GET /instruments          (lista instrumentos)                     │
│  ├── GET /candles/{id}         (velas históricas)                       │
│  ├── POST /orders              (colocar orden)                          │
│  ├── DELETE /orders/{id}       (cancelar orden)                         │
│  └── GET /portfolio            (posiciones abiertas)                    │
│                                                                         │
│  WebSocket: wss://ws.etoro.com/ws                                       │
│  └── stream candles en tiempo real                                      │
│                                                                         │
└────────────────┬───────────────────────────────────┬────────────────────┘
                 │                                   │
        ┌────────┘                                   └────────┐
        │ rate-limited                                        │
        │ 60 GET/min                                          │
        │ 20 POST/min                                         │
        ▼                                                     ▼
┌───────────────────┐                             ┌───────────────────────┐
│  lib/              │                             │  lib/                 │
│  etoro_client.py   │  REST async (httpx)         │  etoro_ws.py          │
│  rate_limiter.py   │                             │  auto-reconnect       │
│  instrument_cache  │                             │  (websockets)         │
└────────┬──────────┘                             └───────────────────────┘
         │
         │  Candles, portfolio, orders
         ▼
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  strategy/   ← LÓGICA PURA (sin I/O, sin API)               │
│  ══════════                                                  │
│                                                              │
│  ma500.py ──────▶ trend.py ──────▶ box_engine.py             │
│  (MA 500)        (HH/HL/LH/LL)    (BUILDING→CONFIRMED→      │
│                                     BROKEN)                  │
│                                       │                      │
│                        ┌──────────────┤                      │
│                        ▼              ▼                      │
│                   signals.py    bubble_engine.py              │
│                   (Señal A/B)   structure_engine.py           │
│                        │        rejection.py                 │
│                        ▼        session_filter.py            │
│                   risk.py       invalidation.py              │
│                   (1% + frag)                                │
│                                                              │
└──────────────┬───────────────────────────────────────────────┘
               │
               │  Signal {entry, sl, direction, lot}
               ▼
┌──────────────────────────────────────────────────────────────┐
│  (si --agent)                                                │
│                                                              │
│  agent/llm_bridge.py ──────────▶ Ollama (localhost:11434)    │
│                                   o OpenAI-compatible        │
│                                                              │
│  Entrada:  contexto de la señal                              │
│  Salida:   {verdict: APPROVE|VETO|ABSTAIN, confidence, why} │
│                                                              │
└──────────────┬───────────────────────────────────────────────┘
               │
               │  Si aprobado (o modo bot sin LLM)
               ▼
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  execution/                                                  │
│  ══════════                                                  │
│                                                              │
│  order_manager.py ────▶ eToro API (POST /orders)             │
│  position_manager.py ──▶ Trailing SL, breakeven, cierre     │
│  portfolio_tracker.py ─▶ Capital, P&L, límites diarios      │
│                                                              │
└──────────────────────────────────────────────────────────────┘
               │
               │  Todo se logea
               ▼
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  logging_arpa/                                               │
│  ═════════════                                               │
│                                                              │
│  logs/{env}/                                                 │
│  ├── analysis/   ← trend, MA500, box por ciclo              │
│  ├── signals/    ← señales A/B detectadas                    │
│  ├── orders/     ← órdenes colocadas/canceladas             │
│  ├── positions/  ← SL movidos, cierres                      │
│  ├── state/      ← estado del agente por ciclo              │
│  ├── info/       ← veredictos del LLM                       │
│  ├── errors/     ← excepciones                              │
│  └── summary/    ← resumen diario                           │
│                                                              │
│  Formato: JSONL (una línea JSON por evento)                  │
│  Rotación: un archivo por día (YYYY-MM-DD.jsonl)             │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## 6. TradingView vs Bot — qué hace cada uno

```
┌──────────────────────────┐          ┌──────────────────────────┐
│      TradingView         │          │      Bot / Agent         │
│      (visual)            │          │      (automático)        │
├──────────────────────────┤          ├──────────────────────────┤
│                          │          │                          │
│  ArpaBox_Indicator       │          │  strategy/               │
│  ├─ Box Engine (macro)   │ ◀═══════╪═▶ box_engine.py          │
│  ├─ Bubble Engine (micro)│ ◀═══════╪═▶ bubble_engine.py       │
│  └─ MA 500               │ ◀═══════╪═▶ ma500.py               │
│                          │          │                          │
│  ArpaBox_StructBoxes     │          │  strategy/               │
│  ├─ Structure Engine     │ ◀═══════╪═▶ structure_engine.py    │
│  ├─ ZigZag HH/HL/LH/LL  │ ◀═══════╪═▶ trend.py               │
│  ├─ AB Levels (debug)    │          │                          │
│  ├─ Pivot Boxes (debug)  │          │  (debug tools son solo   │
│  └─ Raw Pivots (debug)   │          │   visuales, no en el bot)│
│                          │          │                          │
├──────────────────────────┤          ├──────────────────────────┤
│  Lenguaje: Pine Script   │          │  Lenguaje: Python        │
│  Ejecución: en TV cloud  │          │  Ejecución: tu PC/VPS    │
│  Output: gráficos        │          │  Output: órdenes + logs  │
│  Trading: manual (tú)    │          │  Trading: automático     │
└──────────────────────────┘          └──────────────────────────┘
         ◀═══════╪═▶  = misma lógica, diferente implementación
```

---

## 7. Instrumentos operados

| Símbolo | Tipo | Notas |
|---------|------|-------|
| XAUUSD | Commodity | Oro — el principal |
| BTCUSD | Crypto | Bitcoin |
| ETHUSD | Crypto | Ethereum |
| EURUSD | Forex | Euro/Dólar |
| GBPUSD | Forex | Libra/Dólar |
| US500 | Índice | S&P 500 |
| NAS100 | Índice | Nasdaq 100 |

Todos se configuran en `config/instruments.json`. El `instrument_id` se resuelve automáticamente contra la API de eToro al arrancar.
