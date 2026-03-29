# Arpa Box — Pseudocódigo para Construcción de Cajitas

> Objetivo: definir una lógica **mecánica y programable** para construir las cajas tal como se ve en tus imágenes.
> Este documento solo trata la detección/validación de cajas, no entradas ni gestión de trade.

---

## 1) Idea operativa (tu lógica formalizada)

La caja nace desde un extremo y pasa por 3 fases:

1. **Ancla inicial**:
   Se detecta un extremo local (mínimo o máximo) y ahí empieza la nueva caja.

2. **Expansión de altura**:
   Mientras el precio siga extendiéndose en contra del ancla (si ancla en mínimo, sube; si ancla en máximo, baja), la caja aumenta su altura.

3. **Validación por retroceso interno**:
   La caja queda validada cuando aparece retroceso interno suficiente contra el último impulso.
   Ese umbral es configurable: `confirm_ratio` (ejemplo: 0.50 o 0.25).

Interpretación:
- `confirm_ratio = 0.50` exige consolidación más clara.
- `confirm_ratio = 0.25` confirma antes y evita perder impulsos fuertes que no retroceden tanto.

---

## 2) Parámetros configurables

```
BoxConfig {
    swing_lookback: Integer = 3
    min_box_height_points: Float = 0.0

    // % mínimo de retorno interno para confirmar caja.
    // 0.50 = regla clásica; 0.25 = más sensible.
    confirm_ratio: Float = 0.50

    // Para considerar que hubo ruptura real, no simple toque.
    breakout_buffer_points: Float = 0.0

    // Para evitar cajas infinitas: máximo de velas en fase expansión.
    max_build_bars: Integer = 200
}
```

---

## 3) Modelo de estado de una caja

```
Enum Direction {
    UP_BOX      // caja nacida desde mínimo, crece hacia arriba
    DOWN_BOX    // caja nacida desde máximo, crece hacia abajo
}

Enum BoxPhase {
    BUILDING,   // formando altura
    CONFIRMED,  // validada por retroceso interno >= confirm_ratio
    BROKEN      // rota y cerrada
}

Box {
    id: Integer
    start_index: Integer
    end_index: Integer OR NULL

    direction: Direction
    phase: BoxPhase

    anchor_price: Float     // precio del extremo inicial
    top: Float
    bottom: Float

    // Último extremo alcanzado durante BUILDING
    extreme_price: Float
    extreme_index: Integer

    // Nivel de confirmación calculado con confirm_ratio
    confirm_level: Float

    // Extremo del retroceso interno (tracking durante CONFIRMED)
    // Para UP_BOX: el mínimo alcanzado tras confirmación
    // Para DOWN_BOX: el máximo alcanzado tras confirmación
    retrace_price: Float
    retrace_index: Integer

    height: Float
    bars_in_build: Integer
}
```

---

## 4) Reglas matemáticas por dirección

### 4.1 Caja alcista (UP_BOX)
- Ancla: mínimo local `anchor_price = bottom`.
- Expansión: cada nuevo máximo sube `top`.
- Altura: `height = top - bottom`.
- Confirmación: retroceso mínimo hasta

$$confirm\_level = top - height \times confirm\_ratio$$

Se confirma si una vela toca/cierra por debajo de `confirm_level` sin romper `bottom`.

### 4.2 Caja bajista (DOWN_BOX)
- Ancla: máximo local `anchor_price = top`.
- Expansión: cada nuevo mínimo baja `bottom`.
- Altura: `height = top - bottom`.
- Confirmación: rebote mínimo hasta

$$confirm\_level = bottom + height \times confirm\_ratio$$

Se confirma si una vela toca/cierra por encima de `confirm_level` sin romper `top`.

---

## 5) Máquina de estados (núcleo)

```
FUNCTION build_boxes(candles[], cfg: BoxConfig) -> List<Box>

    boxes = []
    active_box = NULL

    FOR i FROM 0 TO len(candles)-1
        c = candles[i]

        // A) Si no hay caja activa, buscar ancla inicial
        IF active_box == NULL THEN
            anchor = detect_anchor(candles, i, cfg.swing_lookback)
            IF anchor != NULL THEN
                active_box = create_box_from_anchor(anchor, i)
            CONTINUE

        // B) Actualizar caja activa según fase
        IF active_box.phase == BUILDING THEN
            update_building_box(active_box, c, i, cfg)

            // Intentar confirmar por retroceso interno
            IF check_confirmation(active_box, c, cfg) THEN
                active_box.phase = CONFIRMED

            // Guardarraíl temporal
            IF active_box.bars_in_build > cfg.max_build_bars THEN
                finalize_as_unconfirmed(active_box, i)
                boxes.append(active_box)
                active_box = NULL

        ELSE IF active_box.phase == CONFIRMED THEN
            // Trackear el retroceso interno mientras la caja vive
            update_retrace_tracking(active_box, c, i)

            // Chequear ruptura en AMBAS direcciones
            breakout = check_breakout(active_box, c, cfg)

            IF breakout != NULL THEN
                active_box.phase = BROKEN
                active_box.end_index = i
                boxes.append(active_box)

                // Crear nueva caja según tipo de ruptura
                active_box = spawn_next_box(active_box, breakout, c, i)
            ELSE
                // Si sigue dentro, extender visualmente la caja en tiempo
                extend_box_time(active_box, i)

    // C) Cierre final si quedó una caja abierta
    IF active_box != NULL THEN
        active_box.end_index = len(candles)-1
        boxes.append(active_box)

    RETURN boxes
```

---

## 6) Detección de ancla inicial

```
FUNCTION detect_anchor(candles[], i, lookback) -> Anchor OR NULL

    // Se confirma un pivote cuando hay velas a ambos lados.
    // Para implementación en tiempo real, esto tiene retraso de lookback velas.
    // NOTA: en backtest puedes mirar "hacia adelante". En live, solo puedes
    // confirmar un swing low/high cuando hayan pasado lookback velas después del extremo.
    // Esto es inherente y aceptable: el retraso es lo que da certeza al pivote.

    IF i < lookback OR i + lookback >= len(candles) THEN
        RETURN NULL

    is_swing_low  = candles[i].low  == MIN(candles[i-lookback : i+lookback].low)
    is_swing_high = candles[i].high == MAX(candles[i-lookback : i+lookback].high)

    IF is_swing_low AND NOT is_swing_high THEN
        RETURN Anchor { type: LOW, price: candles[i].low, index: i }

    IF is_swing_high AND NOT is_swing_low THEN
        RETURN Anchor { type: HIGH, price: candles[i].high, index: i }

    RETURN NULL
```

---

## 7) Crear caja desde ancla

```
FUNCTION create_box_from_anchor(anchor, current_index) -> Box

    box = new Box()
    box.start_index = anchor.index
    box.end_index = NULL
    box.phase = BUILDING
    box.bars_in_build = 0

    IF anchor.type == LOW THEN
        box.direction = UP_BOX
        box.bottom = anchor.price
        box.top = anchor.price
        box.anchor_price = anchor.price
        box.extreme_price = box.top

    ELSE
        box.direction = DOWN_BOX
        box.top = anchor.price
        box.bottom = anchor.price
        box.anchor_price = anchor.price
        box.extreme_price = box.bottom

    recompute_box_levels(box, confirm_ratio = 0.50) // temporal, luego se actualiza con cfg
    RETURN box
```

---

## 8) Actualizar caja en fase BUILDING

```
FUNCTION update_building_box(box, candle, i, cfg)

    box.bars_in_build += 1

    IF box.direction == UP_BOX THEN
        // Mientras aparezcan máximos nuevos, crece altura
        IF candle.high > box.top THEN
            box.top = candle.high
            box.extreme_price = candle.high
            box.extreme_index = i

    ELSE // DOWN_BOX
        IF candle.low < box.bottom THEN
            box.bottom = candle.low
            box.extreme_price = candle.low
            box.extreme_index = i

    // Evitar micro-cajas por ruido
    box.height = box.top - box.bottom
    IF box.height < cfg.min_box_height_points THEN
        RETURN

    // Recalcular nivel de confirmación dinámico
    recompute_box_levels(box, cfg.confirm_ratio)
```

---

## 9) Confirmación por retroceso interno

```
FUNCTION check_confirmation(box, candle, cfg) -> Boolean

    IF box.height < cfg.min_box_height_points THEN
        RETURN FALSE

    IF box.direction == UP_BOX THEN
        // Retroceso interno suficiente desde el máximo de caja
        touched_confirm = candle.low <= box.confirm_level

        // Invalida si rompe ancla por abajo durante BUILDING
        broke_anchor = candle.close < (box.bottom - cfg.breakout_buffer_points)

        RETURN touched_confirm AND NOT broke_anchor

    ELSE // DOWN_BOX
        touched_confirm = candle.high >= box.confirm_level
        broke_anchor = candle.close > (box.top + cfg.breakout_buffer_points)

        RETURN touched_confirm AND NOT broke_anchor
```

---

## 10) Tracking del retroceso en fase CONFIRMED

```
FUNCTION update_retrace_tracking(box, candle, i)

    // Registrar el punto más profundo del retroceso interno.
    // Esto se usará como ancla de la siguiente caja en caso de continuación.

    IF box.direction == UP_BOX THEN
        // En caja alcista, el retroceso va hacia abajo
        IF box.retrace_price == NULL OR candle.low < box.retrace_price THEN
            box.retrace_price = candle.low
            box.retrace_index = i

    ELSE // DOWN_BOX
        // En caja bajista, el retroceso va hacia arriba
        IF box.retrace_price == NULL OR candle.high > box.retrace_price THEN
            box.retrace_price = candle.high
            box.retrace_index = i
```

---

## 11) Ruptura de caja confirmada (AMBAS direcciones)

```
Enum BreakoutType { CONTINUATION, FAILURE }

FUNCTION check_breakout(box, candle, cfg) -> BreakoutResult OR NULL

    buffer = cfg.breakout_buffer_points

    IF box.direction == UP_BOX THEN
        // CONTINUACIÓN: precio rompe el techo → tendencia sigue
        IF candle.close > (box.top + buffer) THEN
            RETURN { type: CONTINUATION }

        // FALLO: precio rompe el suelo → estructura invalidada
        IF candle.close < (box.bottom - buffer) THEN
            RETURN { type: FAILURE }

    ELSE // DOWN_BOX
        // CONTINUACIÓN: precio rompe el suelo → tendencia sigue
        IF candle.close < (box.bottom - buffer) THEN
            RETURN { type: CONTINUATION }

        // FALLO: precio rompe el techo → estructura invalidada
        IF candle.close > (box.top + buffer) THEN
            RETURN { type: FAILURE }

    RETURN NULL
```

---

## 12) Encadenar la siguiente caja

```
FUNCTION spawn_next_box(old_box, breakout, candle, i) -> Box

    // Dos casos muy distintos según el tipo de ruptura:

    IF breakout.type == CONTINUATION THEN
        // La tendencia continúa. La nueva caja nace desde el punto
        // más profundo del retroceso interno de la caja anterior.
        // Esto reproduce el efecto "escalera" de tus imágenes.

        IF old_box.direction == UP_BOX THEN
            // Retroceso fue hacia abajo → ancla en ese mínimo
            new_anchor = Anchor {
                type:  LOW,
                price: old_box.retrace_price,
                index: old_box.retrace_index
            }
            // Nueva caja = otra UP_BOX (misma dirección)
        ELSE
            new_anchor = Anchor {
                type:  HIGH,
                price: old_box.retrace_price,
                index: old_box.retrace_index
            }
            // Nueva caja = otra DOWN_BOX (misma dirección)

    ELSE // FAILURE
        // Estructura rota. Nueva caja nace desde el extremo opuesto.

        IF old_box.direction == UP_BOX THEN
            new_anchor = Anchor {
                type:  HIGH,
                price: old_box.top,
                index: old_box.extreme_index
            }
            // Nueva caja = DOWN_BOX (dirección opuesta)
        ELSE
            new_anchor = Anchor {
                type:  LOW,
                price: old_box.bottom,
                index: old_box.extreme_index
            }
            // Nueva caja = UP_BOX (dirección opuesta)

    new_box = create_box_from_anchor(new_anchor, i)
    RETURN new_box
```

---

## 13) Punto clave que se ve en tus imágenes

Patrón observado:
- Cada caja se forma por **impulso + retroceso interno mínimo**.
- Si no hay retroceso suficiente, la caja sigue en BUILDING (se estira en altura).
- Cuando rompe una caja confirmada, aparece una nueva caja encadenada en dirección contraria o de continuación, creando una secuencia tipo escalones.

Esto coincide con tu explicación:
1. Detecto extremo inicial.
2. Dejo expandir altura.
3. Confirmo al volver X% (50% o 25%).

---

## 14) Variantes recomendadas para robustez

```
// Variante A: Confirmación por cierre (más estricta)
touched_confirm = candle.close <= confirm_level   // UP_BOX

a lo inverso para DOWN_BOX

// Variante B: Confirmación por toque (más sensible)
touched_confirm = candle.low <= confirm_level     // UP_BOX

// Variante C: Mixta (recomendada)
// Al menos 1 toque + 1 cierre parcial de aceptación en 2 velas.
```

Regla práctica:
- Mercado tendencial fuerte: usar `confirm_ratio = 0.25`.
- Mercado más balanceado: usar `confirm_ratio = 0.50`.

---

## 15) Mini ejemplo numérico

```
Ancla LOW en 100.0  -> UP_BOX
Nuevo máximo en 108.0
Altura = 8.0

Si confirm_ratio = 0.50:
confirm_level = 108 - 8*0.50 = 104.0
Se confirma al tocar/cerrar 104.0 o menos (sin romper 100.0)

Si confirm_ratio = 0.25:
confirm_level = 108 - 8*0.25 = 106.0
Se confirma antes (más sensible)
```

---

## 16) Salida esperada del motor

El detector debe devolver una estructura por caja:

```
DetectedBox {
    id
    direction
    phase
    start_time
    end_time
    top
    bottom
    height
    confirm_ratio_used
    confirmed_at_time
    broken_at_time
}
```

Con esto puedes:
- Pintar cajas en TradingView o backend.
- Medir cuántas cajas terminan en ruptura útil.
- Optimizar `confirm_ratio`, `lookback` y `breakout_buffer_points` por activo/timeframe.
