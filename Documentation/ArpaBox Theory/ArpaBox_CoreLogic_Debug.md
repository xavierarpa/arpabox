# ArpaBox Core Logic — Paso a Paso (Debug Reference)

> Documento generado trazando el código real en `Platforms/core/arpabox/`.
> No es teoría, es lo que el código **hace** bar por bar.

---

## 0. Resumen Rápido — ¿Qué hace el bot?

### ¿Cómo decide entrar?

1. Espera a que se forme una **caja** (zona donde el precio se quedó atrapado un rato)
2. Mira si el mercado tiene **tendencia** (precio por encima de la media de 500 velas + máximos/mínimos crecientes)
3. Cuando el precio **retrocede al centro de la caja** y muestra rechazo (mecha larga, vela envolvente…) → **entra** en la dirección de la tendencia
4. El **stop loss** se pone en el extremo opuesto de la caja

### ¿Cómo gestiona el trade?

5. Si el precio se mueve **a favor un 50% de la distancia al SL** → mueve el SL a la entrada (breakeven)
6. Si se forma una **nueva caja confirmada** más arriba/abajo → arrastra el SL a esa caja
7. No tiene take profit fijo — depende de que el SL se vaya moviendo

### ¿Cómo sale?

8. **SL tocado** → cierra al precio del SL
9. **Se acaban las velas** (fin del backtest) → cierra al último precio

### ¿Por qué hay tantos trades en $0.00?

10. El SL se mueve a breakeven **demasiado rápido** (basta un movimiento pequeño a favor)
11. Después de mover a BE, el SL se queda **estancado en la entrada** — no sigue subiendo
12. El precio va a favor, vuelve, y toca el SL en la entrada → **$0.00**
13. Los MFE (mejor momento del trade) muestran que el profit SÍ estuvo ahí, pero no se capturó

### ¿Qué habría que tocar para mejorar?

14. **Mover BE más tarde** — que necesite más ganancia antes de proteger (ej: que llegue a 1R, no 0.5R)
15. **Trailing de profit** — que después de BE, el SL siga subiendo con el precio (ej: escalonado cada 0.5R)
16. **Take profit parcial** — cerrar parte del trade cuando va bien, dejar correr el resto
17. **Trend más estricto** — pedir más evidencia de tendencia para evitar entrar en rangos

---

## 1. Flujo General (`backtest/engine.py` → `BacktestEngine.run()`)

```
Para cada vela[i] desde MA_PERIOD hasta el final:
│
├─ engine.update(candle, i, candles)     # actualiza el BoxEngine (state machine)
│
├─ SI hay trade abierto (open_trade):
│   ├─ Calcular MAE / MFE
│   ├─ ¿SL tocado?  → Cerrar trade, registrar P&L
│   ├─ SI NO → ¿Mover SL a breakeven?
│   └─ SI NO → ¿Trail SL con nueva box?
│   └─ continue (no buscar señales mientras hay trade abierto)
│
├─ SI NO hay trade abierto:
│   ├─ Calcular trend (MA500 + estructura HH/HL o LH/LL)
│   ├─ ¿Hay active_box en fase CONFIRMED?
│   ├─ ¿Pasa check_invalidation?
│   ├─ Intentar detect_signal_a (retrace + rejection)
│   ├─ Si no → intentar detect_signal_b (breakout + MA cross)
│   └─ Si hay signal → abrir trade
│
└─ Al terminar todas las velas:
    └─ Si queda trade abierto → cerrar al close de la última vela ("End of data")
```

---

## 2. Detección de Trend (`strategy/trend.py`)

```python
get_trend(closes, highs, lows, ma500_values, structure_bars=20)
```

1. `last_close > last_ma` → candidato BULLISH
2. `last_close < last_ma` → candidato BEARISH
3. Luego verifica estructura en los últimos 20 bars:
   - BULLISH requiere: **al menos** 1 Higher-High **Y** 1 Higher-Low
   - BEARISH requiere: **al menos** 1 Lower-High **Y** 1 Lower-Low
4. Si no cumple estructura → `UNDEFINED` (no se buscan señales)

⚠️ **Punto débil**: `_is_ascending()` solo pide que **exista al menos 1** HH y 1 HL en 20 bars. 
Es muy permisivo — en un rango lateral se puede cumplir fácilmente.

---

## 3. Señal A: Retrace + Rejection (`strategy/signals.py`)

```python
detect_signal_a(candles[-2:], active_box, trend, tolerance_pct=0.30)
```

**BULLISH:**
1. `last.close >= fib_0.764` (si cierra por debajo, invalidado)
2. `last.low <= mid50` AND `last.close >= mid50` (tocó la zona y cerró arriba)
3. Rejection en `mid50`: pin bar, engulfing, o wick rejection

**BEARISH:** (inverso)
1. `last.close <= fib_0.764`
2. `last.high >= mid50` AND `last.close <= mid50`
3. Rejection en `mid50`

**Entry**: `mid50` (mitad de la box)  
**SL**: `box.bottom` (bull) o `box.top` (bear)

---

## 4. Señal B: Breakout + MA Cross (`strategy/signals.py`)

```python
detect_signal_b(candles[-2:], active_box, trend, ma500[-2:])
```

Requiere que **en la misma vela**:
1. Breakout: `prev.close <= box.top` → `last.close > box.top` (bull)
2. MA cross: `prev.close <= prev_ma` → `last.close > last_ma` (bull)

**Entry**: `last.close`  
**SL**: `box.bottom` (bull) o `box.top` (bear)

⚠️ **Muy restrictivo**: pide breakout + MA cross en la **exacta misma vela**. 
En timeframes altos (Daily) esto es extremadamente raro.

---

## 5. Rejection Detection (`strategy/rejection.py`)

```python
detect_rejection(candle, prev, zone_price, trend, tolerance_pct=0.30, wick_body_ratio=2.0, wick_range_ratio=0.6)
```

Primero verifica que la vela **tocó** la zona:
- BULL: `|candle.low - zone_price| <= range * 0.30`
- BEAR: `|candle.high - zone_price| <= range * 0.30`

Luego necesita **al menos uno** de:
- **Pin bar**: wick inferior > 2× body, candle alcista
- **Engulfing**: cuerpo envuelve completamente el cuerpo de la vela anterior
- **Wick rejection**: wick inferior > 60% del rango total, close > zone

---

## 6. Invalidation (`strategy/invalidation.py`)

Antes de buscar señal, se comprueba:
1. Close por debajo del fib 0.764 → "retrace structure broken"
2. Close cruzó MA500 contra el trend → "trend invalidated"
3. Spread > 2× normal (en backtest: spread=0, nunca se activa)

⚠️ **Nota**: invalidation chequea lo mismo que Signal A ya chequea internamente. 
Es un doble filtro, pero no está de más.

---

## 7. Trade Abierto — Gestión Bar por Bar

### 7a. MAE / MFE (tracking pasivo)

```python
# BULLISH:
unrealised_best  = (c.high - entry) * lot * point_value   → MFE
unrealised_worst = (c.low  - entry) * lot * point_value   → MAE

# BEARISH:
unrealised_best  = (entry - c.low)  * lot * point_value   → MFE
unrealised_worst = (entry - c.high) * lot * point_value   → MAE
```

Se guarda el **máximo** MFE y **mínimo** MAE (peor P&L no realizado).

### 7b. Check SL Hit

```python
# BULLISH: c.low  <= sl_price  → SL hit
# BEARISH: c.high >= sl_price  → SL hit
```

Si SL hit:
- `exit_price = sl_price` (asume fill exacto en SL, no slippage)
- `pnl = (exit - entry) * direction * lot * point_value`

### 7c. Move SL → Breakeven ⭐

```python
sl_dist = abs(entry - original_sl)
be_threshold = sl_dist * 0.5        # 50% del riesgo inicial

# BULLISH:
favorable = c.close - entry
if favorable >= be_threshold AND sl_price < entry:
    sl_price = entry                 # SL sube a breakeven
    sl_moved_be = True

# BEARISH:
favorable = entry - c.close
if favorable >= be_threshold AND sl_price > entry:
    sl_price = entry                 # SL baja a breakeven
    sl_moved_be = True
```

⚠️ **PROBLEMA CLAVE DE LOS BREAKEVENS**:

1. **Threshold muy bajo (50%)**: Si el SL está a 100 pips, basta con que el precio se mueva 50 pips a favor (basado en `close`, no en `high/low`) para mover el SL a BE. 
   - El precio puede ir 50 pips a favor → SL se mueve a entry → el precio retrocede → **SL hit en entry = P&L $0.00**.

2. **Se evalúa con `c.close`**: Solo mira el cierre de la vela, no el high/low. Esto significa que una vela puede:
   - Hacer un high que supere el threshold → pero cerrar por debajo → NO se mueve BE
   - O cerrar justo arriba del threshold → SE mueve BE → y en la siguiente vela retrocede

3. **No hay trailing profit lock**: Después de mover a BE, no hay ningún mecanismo para mover el SL **más allá** de entry (salvo el trail con nueva box). Si el precio va +200 pips y luego retrocede, se pierde todo y sale en $0.

4. **Check order**: El SL hit se evalúa **ANTES** del BE move. Esto es correcto — si el SL se toca en la misma vela, se cierra con el SL anterior.

### 7d. Trail SL con nueva Box

```python
ab = engine.active_box
if ab is not None and ab.phase == BoxPhase.CONFIRMED:
    # BULLISH: si box.bottom > sl_price actual → trail up
    # BEARISH: si box.top < sl_price actual    → trail down
```

⚠️ **Raramente se activa**: Requiere que se forme una **nueva** box CONFIRMED mientras el trade está abierto. En timeframes altos esto es poco frecuente porque las boxes tardan muchas barras en formarse.

---

## 8. P&L en Breakeven — ¿Por qué tantos $0.00?

Secuencia típica de un trade BE:

```
Bar N:   Signal A detectada → LONG @ mid50, SL @ box.bottom
Bar N+1: Precio sube un poco
Bar N+2: close ≥ entry + 0.5 * sl_dist → SL se mueve a entry
Bar N+3: Precio retrocede
Bar N+5: c.low ≤ entry → SL hit → exit @ entry → P&L = $0.00
```

**El ratio actual de BE es altísimo** porque:

| Factor | Efecto |
|--------|--------|
| `be_threshold = 0.5 * sl_dist` | Se activa BE demasiado pronto |
| No hay profit trail después de BE | El trade queda "atrapado" en $0 |
| Entry en `mid50` | Está en medio de la box — el precio oscila naturalmente alrededor |
| SL inicial en `box.bottom/top` | SL suele estar lejos → se mueve BE rápido (umbral bajo en pips absolutos) |

---

## 9. Problemas Identificados y Posibles Mejoras

### 🔴 Problema 1: BE demasiado agresivo
- **Actual**: `be_threshold = sl_dist * 0.5`
- **Efecto**: De 16 trades, 10 mueven a BE, y 8 terminan en $0
- **Opciones**:
  - Subir a `sl_dist * 1.0` (requiere 1R a favor antes de mover)
  - Usar `c.high`/`c.low` en vez de `c.close` para el threshold
  - No mover a BE, solo trail con nuevas boxes

### 🔴 Problema 2: Sin trailing después de BE
- **Actual**: Después de BE, el único trail es con nueva box CONFIRMED
- **Efecto**: Trades que van +2R y vuelven a $0
- **Dato del backtest**: MFE promedio de los BE trades ≫ 0. El profit está ahí pero se pierde.
- **Opciones**:
  - Trail escalonado: mover SL a entry + 0.5R cuando llega a +1R, etc.
  - Trail con porcentaje del MFE (ej: trail a 50% del max profit visto)
  - Trail con ATR

### 🟡 Problema 3: Trend detection muy permisiva
- **Actual**: Basta 1 HH + 1 HL en 20 barras para BULLISH
- **Efecto**: Se detectan tendencias en rangos laterales → señales falsas
- **Opciones**:
  - Requerir mayoría de HH/HL (ej: 3 de 5)
  - Ponderar con distancia a MA500

### 🟡 Problema 4: Signal B casi nunca se activa
- **Actual**: Breakout + MA cross en la **misma** vela
- **En Daily**: Extremadamente improbable
- **Opciones**:
  - Permitir lookback de 2-3 barras para el MA cross
  - O simplemente aceptar que Signal B es para timeframes bajos

### 🟢 Problema 5: No hay TP (Take Profit)
- **Actual**: Sin TP. El trade solo sale por SL o "End of data"
- **Efecto**: Los winners dependen 100% del trailing (que raramente funciona)
- **Opciones**:
  - TP a 2R o 3R
  - TP parcial: cerrar 50% a 1R, trail el resto
  - TP en siguiente zona de box

---

## 10. Mapa de Archivos

| Archivo | Responsabilidad |
|---------|----------------|
| `backtest/engine.py` | Loop principal bar-by-bar, gestión de trade abierto, BE/trail |
| `backtest/runner.py` | Orquestra pipeline: config → engine → report → visualize |
| `strategy/box_engine.py` | State machine BUILDING→CONFIRMED→BROKEN |
| `strategy/trend.py` | Trend detection con MA500 + HH/HL |
| `strategy/signals.py` | Signal A (retrace+rejection) y Signal B (breakout+MA cross) |
| `strategy/rejection.py` | Pin bar, engulfing, wick rejection |
| `strategy/invalidation.py` | Filtros pre-señal (fib764, MA cross, spread) |
| `strategy/risk.py` | Position sizing (risk% / SL distance) |
| `backtest/metrics.py` | Métricas post-backtest |
| `backtest/visualize.py` | Genera charts.html |
