# ArpaBox — Bloques de Estrategia (Modular)

Cada bloque = un `.pine` independiente en el futuro.
Se pueden combinar a voluntad con `pines2pine`.

> Referencia: `subindicators/` ya tiene los motores visuales separados.
> Aquí van las **confirmaciones y ejecuciones** que producen señales de trading.

---

## Mapa de Bloques

| #  | Bloque                     | Tipo           | Depende de            | Archivo futuro             |
|----|----------------------------|----------------|-----------------------|----------------------------|
| 1  | Box Engine (Core)          | Detección      | —                     | `BoxEngine_Core.pine`      |
| 2  | MA500 Filter               | Filtro         | —                     | `MA500_Filter.pine`        |
| 3  | Session Filter             | Filtro         | —                     | `Session_Filter.pine`      |
| 4  | Signal A — Retroceso 50%   | Señal entrada  | Box Engine, MA500     | `Signal_A_Retracement.pine`|
| 5  | Signal B — Ruptura         | Señal entrada  | Box Engine, MA500     | `Signal_B_Breakout.pine`   |
| 6  | Fibonacci Levels           | Confirmación   | Box Engine            | `Fib_Levels.pine`          |
| 7  | Rejection Candle           | Confirmación   | —                     | `Rejection_Candle.pine`    |
| 8  | Entradas Fragmentadas      | Ejecución      | Fib Levels            | `Fragmented_Entry.pine`    |
| 9  | Position Sizing (1% SL)    | Ejecución      | —                     | `Position_Sizing.pine`     |
| 10 | Breakeven                  | Gestión        | —                     | `Breakeven.pine`           |
| 11 | Trailing por Cajas         | Gestión        | Box Engine            | `Trailing_Boxes.pine`      |
| 12 | Daily Trade Limiter        | Filtro         | —                     | `Daily_Limiter.pine`       |

---

## Bloque 1 — Box Engine (Core)

**Propósito:** Detectar swings, construir cajas (BUILDING → CONFIRMED → BROKEN), reciclar tras ruptura.

**Inputs:**
- `Swing Lookback` (int, default 1)
- `Confirm Ratio` (float, default 0.50)

**Exports (variables que otros bloques consumen):**
- `bx_phase` → NONE / BUILDING / CONFIRMED
- `bx_dir` → DIR_UP / DIR_DOWN
- `bx_top`, `bx_bottom` → extremos de la caja
- `bx_anchor`, `bx_extreme`
- `bx_retrace`, `bx_retraceIdx`
- `bx_startIdx`

**Máquina de estados:**
```
NONE ──[swing detectado]──→ BUILDING
BUILDING ──[retroceso ≥ ratio]──→ CONFIRMED
CONFIRMED ──[cierre fuera de caja]──→ BUILDING (nueva caja)
CONFIRMED ──[ruptura contra-dirección]──→ BUILDING (cambio dirección)
```

**Lógica clave:**
1. Buscar swing low/high con lookback N
2. En BUILDING: expandir extremo, contar barras, lock tras N barras sin nuevo extremo
3. En CONFIRMED: detectar ruptura por cierre fuera de caja → reciclar

---

## Bloque 2 — MA500 Filter

**Propósito:** Filtro macro de tendencia. Solo longs si precio > MA500, solo shorts si precio < MA500.

**Inputs:**
- `Usar filtro MA` (bool, default true)
- `MA Length` (int, default 500)

**Exports:**
- `ma500` → valor SMA
- `maBullish` → bool (OK para longs)
- `maBearish` → bool (OK para shorts)

**Lógica:**
```
ma500 = ta.sma(close, length)
maBullish = not useMaFilter or close > ma500
maBearish = not useMaFilter or close < ma500
```

---

## Bloque 3 — Session Filter

**Propósito:** Restringir operativa a horarios de alta liquidez.

**Inputs:**
- `Usar filtro sesiones` (bool, default false)
- `Sesión Londres` (session, default "0900-1000")
- `Sesión New York` (session, default "1530-1630")

**Exports:**
- `inSession` → bool

**Lógica:**
```
inLondon  = time(timeframe.period, sessionLon, "UTC")
inNY      = time(timeframe.period, sessionNY, "UTC")
inSession = not useSession or (inLondon > 0 or inNY > 0)
```

**Nota:** En teoría PDF, el solapamiento Londres-NY (14:00-17:00 hora española) es la zona óptima. Considerar añadir como tercera franja configurable.

---

## Bloque 4 — Signal A: Retroceso 50%

**Propósito:** Señal principal. Entrada cuando precio retrocede al 50% de caja confirmada + muestra rechazo.

**Requiere:** Box Engine (CONFIRMED), MA500 Filter, Rejection Candle

**Condiciones LONG:**
1. `bx_phase == CONFIRMED` y `bx_dir == DIR_UP`
2. `maBullish == true`
3. `low <= fib50` y `close > fib50` (tocó zona y cerró encima)
4. Vela de rechazo alcista **o** cierre alcista encima del 50%
5. No hay posición abierta
6. `inSession` y `canTrade`

**Condiciones SHORT:** espejo invertido.

**SL:** Extremo opuesto de la caja (`bx_bottom` para longs, `bx_top` para shorts).

**Invalidación:** Si cierre pasa de 0.764 → cancelar señal.

---

## Bloque 5 — Signal B: Ruptura

**Propósito:** Entrada en ruptura de caja a favor de tendencia + confirmación MA.

**Requiere:** Box Engine (CONFIRMED), MA500 Filter

**Condiciones LONG:**
1. `bx_phase == CONFIRMED` y `bx_dir == DIR_UP`
2. Cierre rompe `bx_top` (breakout a favor)
3. `maBullish == true`
4. No hay posición abierta
5. `inSession` y `canTrade`

**Condiciones SHORT:** espejo invertido.

**SL:** Extremo opuesto de la caja.

**Nota teoría:** "Una ruptura sola no basta. Debe romperse la caja **y** cruzarse la media móvil en esa dirección."

---

## Bloque 6 — Fibonacci Levels

**Propósito:** Calcular niveles 0.5, 0.618, 0.764 dentro de la caja para confirmación de retroceso y entradas fragmentadas.

**Requiere:** Box Engine

**Exports:**
- `fib50`, `fib618`, `fib764`

**Lógica:**
```
h = bx_top - bx_bottom
DIR_UP:
    fib50  = bx_top - h * 0.5
    fib618 = bx_top - h * 0.618
    fib764 = bx_top - h * 0.764
DIR_DOWN:
    fib50  = bx_bottom + h * 0.5
    fib618 = bx_bottom + h * 0.618
    fib764 = bx_bottom + h * 0.764
```

**Regla de invalidación:** Si cierre pasa de 0.764 → entrada inválida, estructura rota.

---

## Bloque 7 — Rejection Candle

**Propósito:** Detectar vela de rechazo (pin bar, hammer, engulfing) en zona clave.

**Exports:**
- `isRejection(dir)` → bool

**Lógica:**
```
body      = |close - open|
range     = high - low
bodyRatio = body / range

DIR_UP  (alcista): lowerWick / range > 0.5 and bodyRatio < 0.4
DIR_DOWN (bajista): upperWick / range > 0.5 and bodyRatio < 0.4
```

**Mejoras futuras posibles:**
- Añadir detección de engulfing pattern
- Parametrizar umbrales (wick ratio, body ratio)
- Combinar con volumen (si disponible)

---

## Bloque 8 — Entradas Fragmentadas (Fib)

**Propósito:** Dividir el 1% de riesgo en 3 órdenes limit en niveles Fib (0.5, 0.618, 0.764).

**Requiere:** Fib Levels, Position Sizing

**Lógica:**
```
qty_total = calcQty(entry, sl)
qty_each  = qty_total / 3

order 1: limit @ fib50   → qty_each
order 2: limit @ fib618  → qty_each
order 3: limit @ fib764  → qty_each
```

**Ventaja (de la teoría):**
- Si solo toca 0.5 → entrada mínima asegurada
- Si baja a 0.618 → mejor precio promedio, menor pérdida potencial
- Si baja a 0.764 → aún mejor RR
- Si se invalida (pasa 0.764) → cancelar órdenes no ejecutadas

**SL:** Mismo para las 3 órdenes (extremo de caja).

---

## Bloque 9 — Position Sizing (1% SL)

**Propósito:** Calcular qty para que SL = 1% del capital.

**Inputs:**
- `Riesgo %` (float, default 1.0)

**Exports:**
- `calcQty(entry, sl)` → float

**Lógica:**
```
riskAmount = equity * (riskPct / 100)
slDist     = |entry - sl|
qty        = slDist > 0 ? riskAmount / slDist : na
```

**Regla:** NUNCA más de 1% por trade. SL pequeño → lotaje mayor → RR gigante.

---

## Bloque 10 — Breakeven

**Propósito:** Mover SL al precio de entrada cuando el trade avanza a favor.

**Inputs:**
- `Usar breakeven` (bool, default true)

**Lógica:**
```
LONG:  if close > trade_entry and trade_sl < trade_entry → SL = entry
SHORT: if close < trade_entry and trade_sl > trade_entry → SL = entry
```

**Teoría:** "Mover SL a la entrada → trade protegido."

---

## Bloque 11 — Trailing por Cajas

**Propósito:** Mover SL al extremo de nueva caja confirmada.

**Requiere:** Box Engine (CONFIRMED)

**Inputs:**
- `Usar trailing` (bool, default true)

**Lógica:**
```
LONG:  if bx_phase == CONFIRMED and bx_bottom > trade_sl → SL = bx_bottom
SHORT: if bx_phase == CONFIRMED and bx_top < trade_sl    → SL = bx_top
```

**Teoría:** "Cuando se forma una nueva caja → mover SL al extremo de esa nueva caja."

---

## Bloque 12 — Daily Trade Limiter

**Propósito:** Limitar operaciones por día para evitar overtrading.

**Inputs:**
- `Max trades/día` (int, default 3)

**Exports:**
- `canTrade` → bool

**Lógica:**
```
var int dailyTrades = 0
if ta.change(time("D")) != 0
    dailyTrades := 0
canTrade = dailyTrades < maxTrades
// Incrementar al ejecutar orden
```

**Teoría:** "1–3 entradas buenas por día es suficiente. Menos operaciones = menos errores."

---

## Combinaciones Previstas

### Combo "Classic ArpaBox"
Bloques: 1 + 2 + 3 + 4 + 6 + 7 + 9 + 10 + 11 + 12
> Caja + MA500 + Sesiones + Signal A + Fib + Rechazo + Sizing + BE + Trail + Limiter

### Combo "Breakout Only"
Bloques: 1 + 2 + 3 + 5 + 9 + 10 + 11 + 12
> Caja + MA500 + Sesiones + Signal B + Sizing + BE + Trail + Limiter

### Combo "Full Fib Fragmentado"
Bloques: 1 + 2 + 3 + 4 + 6 + 7 + 8 + 9 + 10 + 11 + 12
> Todo: Classic + fragmentación

### Combo "Minimal"
Bloques: 1 + 4 + 7 + 9
> Solo caja + Signal A + rechazo + sizing (sin filtros)

---

## Workflow

1. Crear cada bloque como `.pine` en `substrategies/`
2. Cada bloque exporta variables/funciones que otros consumen
3. Usar `pines2pine` para merge selectivo
4. Backtest de cada combo en TradingView
5. Iterar: activar/desactivar bloques con inputs toggle

---

## TODO

- [ ] Bloque 1: BoxEngine_Core.pine
- [ ] Bloque 2: MA500_Filter.pine
- [ ] Bloque 3: Session_Filter.pine
- [ ] Bloque 4: Signal_A_Retracement.pine
- [ ] Bloque 5: Signal_B_Breakout.pine
- [ ] Bloque 6: Fib_Levels.pine
- [ ] Bloque 7: Rejection_Candle.pine
- [ ] Bloque 8: Fragmented_Entry.pine
- [ ] Bloque 9: Position_Sizing.pine
- [ ] Bloque 10: Breakeven.pine
- [ ] Bloque 11: Trailing_Boxes.pine
- [ ] Bloque 12: Daily_Limiter.pine
- [ ] manifest.json para pines2pine con combos
