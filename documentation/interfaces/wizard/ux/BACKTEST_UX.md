# Backtest Wizard — Simulación UX

Simulación navegando el nuevo flujo de backtest personalizable.

---

## Entrada

```
> arpabox
```

```
  📊 Backtest
  🤖 Operar
  📋 Reportes
  🔧 Herramientas
  ⚙  Configuración
  ✕  Salir
```

Selecciono **📊 Backtest**.

---

## Paso 1 — Fuente de Datos

```
? Fuente de datos
  ❯ eToro API        — Public REST, OHLCV directas
    Yahoo Finance     — Gratis, sin API key (yfinance)
    MetaTrader 5      — Terminal local MT5  [requiere MT5 abierto]
```

> Cambio clave: ya no dice "Plataforma". Dice "Fuente de datos".
> La ejecución del backtest siempre usa el **mismo motor** (`arpabox.backtest.runner`),
> solo cambia de dónde vienen las velas.

Selecciono **Yahoo Finance**.

---

## Paso 2 — Símbolo(s)

Lista de tickers depende de la fuente elegida en Paso 1.
Primera opción siempre es **Custom** para input manual.

### Si elegí Yahoo Finance:

```
? Símbolo(s) a testear (SPACE para toggle)
  ❯ ✏  Custom — escribir manualmente
    ── Commodities ──
    ◯ GOLD          (GC=F)
    ◯ XAUUSD        (GC=F)
    ── Crypto ──
    ◉ BTC           (BTC-USD)
    ◯ ETH           (ETH-USD)
    ◯ SOL           (SOL-USD)
    ── Forex ──
    ◉ EURUSD        (EURUSD=X)
    ◯ GBPUSD        (GBPUSD=X)
    ◯ USDJPY        (USDJPY=X)
    ── Indices ──
    ◯ SPX500        (^GSPC)
    ◯ NSDQ100       (^NDX)
    ◯ DJI           (^DJI)
    ── Stocks ──
    ◯ AAPL
    ◯ TSLA
    ◯ NVDA
    ◯ MSFT
    ◯ AMZN
    ◯ META
    ◯ GOOG
```

### Si elegí eToro API:

```
? Símbolo(s) a testear (SPACE para toggle)
  ❯ ✏  Custom — escribir manualmente
    ── Commodity ──
    ◉ GOLD.24-7     (XAUUSD)
    ── Crypto ──
    ◯ BTC           (BTCUSD)
    ◯ ETHUSD
    ── Forex ──
    ◯ EURUSD
    ◯ GBPUSD
    ── Index ──
    ◯ SPX500        (US500)
    ◯ NSDQ100       (NAS100)
```

### Si elegí MetaTrader 5:

```
? Símbolo(s) a testear (SPACE para toggle)
  ❯ ✏  Custom — escribir manualmente
    ◯ XAUUSD        Gold vs USD
    ◯ BTCUSD        Bitcoin vs USD
    ◯ EURUSD        Euro vs USD
    ◯ GBPUSD        British Pound vs USD
    ◯ US500         S&P 500 Index CFD
    ◯ NAS100        Nasdaq 100 Index CFD
```

### Si elijo Custom:

```
? Símbolo(s) (separados por coma)
  > BTCUSD, XAUUSD, PEPE
```

> La lista se carga desde:
> - **eToro**: `scripts/platforms/etoro/config/instruments.json`
> - **Yahoo**: `SYMBOL_MAP` en `scripts/platforms/tradingview/tools/config.py`
> - **MT5**: `scripts/platforms/metatrader5/config/instruments.json`
>
> Agrupados por tipo (Commodity/Crypto/Forex/Index/Stocks).
> Si solo selecciono 1 → backtest single. Si N → backtest multi (loop).

---

## Paso 3 — Indicador y Estrategia

```
? Indicador (.py)
  ❯ ArpaBox_Indicator.py
    ArpaBox_Indicator_v2.py

? Estrategia (.py)
  ❯ ArpaBox_Strategy.py
    ArpaBox_Strategy_v2.py
```

> Misma lógica actual. Lee de `scripts/pines/py/`.

---

## Paso 4 — Timeframe

```
? Timeframe
    1m
  ❯ 5m
    15m
    30m
    1H
    4H
    1D
    1W
```

---

## Paso 5 — Rango de Datos

```
? ¿Cómo definir el rango de datos?
  ❯ Por número de velas    — Últimas N velas
    Por periodo             — 1d, 1mo, 3mo, 6mo, 1y, 2y, 5y, max
    Por fechas              — Desde/hasta fecha específica
```

### Opción A: Por número de velas

```
? Número de velas
  > 1000
```

### Opción B: Por periodo (solo Yahoo Finance)

```
? Periodo
    1d
    5d
    1mo
    3mo
    6mo
  ❯ 1y
    2y
    5y
    max
```

### Opción C: Por fechas (solo Yahoo Finance y MT5)

```
? Fecha inicio (YYYY-MM-DD)
  > 2025-01-01

? Fecha fin (YYYY-MM-DD)  [vacío = hoy]
  > 
```

> Cambio clave: antes solo existía "número de velas".
> Ahora 3 modos de definir rango dependiendo de la fuente.
>
> **Filtrado por capacidad de la fuente:**
> | Fuente         | Velas | Periodo | Fechas |
> |----------------|:-----:|:-------:|:------:|
> | eToro API      |  ✅   |   ❌    |   ❌   |
> | Yahoo Finance  |  ✅   |   ✅    |   ✅   |
> | MetaTrader 5   |  ✅   |   ❌    |   ✅   |
>
> Si eliges eToro → solo aparece "Por número de velas", sin preguntar.
> Si eliges MT5 → aparecen "velas" y "fechas" (no periodo).
> Si eliges Yahoo → aparecen las 3.

---

## Paso 6 — Capital & Riesgo

```
? Capital inicial ($)
  > 10000

? Riesgo por trade (decimal, ej: 0.01 = 1%)
  > 0.01
```

---

## Paso 7 — Sesión Horaria

```
? Sesión horaria
  ❯ always   — sin filtro, opera 24/7
    strict   — Londres 09-10 + NY 15:30-16:30 UTC
    extended — Londres 07-11 + NY 13:30-18 UTC
```

---

## Paso 8 — Max Trades por Día

```
? Máximo de trades simultáneos
  > 3
```

> Antes oculto en toml. Ahora pregunta explícita.

---

## Paso 9 — Opciones Avanzadas

```
? ¿Usar caché de datos?
  ❯ Sí
    No
```

---

## Resumen Pre-Ejecución

```
╭─────────── Parámetros del Backtest ───────────╮
│                                                │
│  Fuente de datos   Yahoo Finance               │
│  Símbolo(s)        GOLD, BTC, EURUSD           │
│  Indicador         ArpaBox_Indicator.py         │
│  Estrategia        ArpaBox_Strategy.py          │
│  Timeframe         5m                           │
│  Rango             Periodo: 1y                  │
│  Capital           $10,000                      │
│  Riesgo            1.0%                         │
│  Max trades/día    3                            │
│  Sesión            always                       │
│  Cache             Sí                           │
│                                                │
╰────────────────────────────────────────────────╯

? ¿Ejecutar? (Y/n)
```

---

## Quick Mode

```
> arpabox backtest --quick
```

Usa todos los defaults de `arpabox.toml`. Zero preguntas. Solo ejecuta.

```
> arpabox backtest --quick --source yahoo --symbols "GOLD,BTC" --period 1y
```

Override parcial via CLI flags. Lo que no se pase → default de toml.

---

## Resumen de Cambios vs Actual

| Antes | Ahora |
|-------|-------|
| "Plataforma" (Etoro/MT5/TV) | "Fuente de datos" (eToro API / Yahoo / MT5) |
| Sin símbolo (hardcoded) | Multi-select por fuente + Custom manual |
| Solo "número de velas" | 3 modos: velas / periodo / fechas (filtrado por fuente) |
| Max trades oculto | Pregunta explícita |
| Sin CLI overrides | `--source`, `--symbols`, `--period`, `--from/--to` |

---

## Nueva Sección en `arpabox.toml`

```toml
[backtest]
source = "etoro"        # etoro | yahoo | mt5
symbols = ["GOLD"]      # default symbols
period = "5m"
range_mode = "count"    # count | period | dates
count = 1000
range_period = "1y"     # solo si range_mode = period
range_start = ""        # solo si range_mode = dates
range_end = ""          # solo si range_mode = dates
capital = 10_000
risk_pct = 0.01
max_trades = 3
session = "always"
engines = ["box", "bubble", "structure", "pivot"]
use_cache = true
```
