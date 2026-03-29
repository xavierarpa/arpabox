# Arpa Box — Pseudocódigo del Sistema de Detección

> Este pseudocódigo describe la lógica completa de la estrategia para ser implementada
> como herramienta de detección automática de oportunidades.
> Las entradas del sistema son velas OHLC (Open, High, Low, Close) de un par/activo.

---

## Tipos de datos necesarios

```
Candle {
    timestamp: DateTime
    open:  Float
    high:  Float
    low:   Float
    close: Float
    volume: Float
}

Box {
    top:    Float      // máximo de la caja
    bottom: Float      // mínimo de la caja
    mid50:  Float      // (top + bottom) / 2
    fib618: Float      // top - (top - bottom) * 0.618  [BUY] | bottom + (top - bottom) * 0.618  [SELL]
    fib764: Float      // top - (top - bottom) * 0.764  [BUY] | bottom + (top - bottom) * 0.764  [SELL]
}

Signal {
    type:        Enum { SIGNAL_A, SIGNAL_B }
    direction:   Enum { BUY, SELL }
    entry_price: Float
    sl_price:    Float
    box:         Box
    timeframe:   String
    timestamp:   DateTime
}
```

---

## Módulo 1 — Calcular la MM500

```
FUNCTION calculate_MA500(candles[]) -> Float[]

    // Requiere al menos 500 velas históricas
    IF len(candles) < 500 THEN
        RETURN ERROR "No hay suficientes datos para MM500"

    ma_values = []

    FOR i FROM 499 TO len(candles) - 1
        sum = 0
        FOR j FROM i-499 TO i
            sum += candles[j].close
        ma_values.append(sum / 500)

    RETURN ma_values
```

---

## Módulo 2 — Determinar la tendencia

```
FUNCTION get_trend(candles[], ma500_values[]) -> Enum { BULLISH, BEARISH, UNDEFINED }

    last_close = candles[-1].close
    last_ma500 = ma500_values[-1]

    // Condición primaria: precio vs MM500
    IF last_close > last_ma500 THEN
        primary_trend = BULLISH
    ELSE IF last_close < last_ma500 THEN
        primary_trend = BEARISH
    ELSE
        RETURN UNDEFINED

    // Condición secundaria: estructura de máximos y mínimos
    // Analizar las últimas N velas para confirmar estructura
    N = 20
    recent_candles = candles[-N:]

    highs = [c.high FOR c IN recent_candles]
    lows  = [c.low  FOR c IN recent_candles]

    // Detectar si los máximos y mínimos siguen la misma dirección
    IF primary_trend == BULLISH THEN
        // Buscar Higher Highs (HH) y Higher Lows (HL)
        structure_confirmed = is_ascending_structure(highs, lows)
    ELSE
        // Buscar Lower Highs (LH) y Lower Lows (LL)
        structure_confirmed = is_descending_structure(highs, lows)

    IF structure_confirmed THEN
        RETURN primary_trend
    ELSE
        RETURN UNDEFINED

    // NOTE: Si UNDEFINED → no operar. Tendencia no clara.
```

---

## Módulo 3 — Detectar y construir la Caja

```
FUNCTION build_box(candles[], trend) -> Box

    // Buscamos el último swing high y swing low significativos
    // Un swing high = vela cuyo high es mayor que las N velas a cada lado
    // Un swing low  = vela cuyo low  es menor que las N velas a cada lado
    SWING_LOOKBACK = 5   // ajustable según timeframe

    swing_highs = detect_swing_highs(candles, SWING_LOOKBACK)
    swing_lows  = detect_swing_lows(candles, SWING_LOOKBACK)

    // Tomar el swing más reciente de cada tipo
    last_swing_high = swing_highs[-1].high
    last_swing_low  = swing_lows[-1].low

    box = Box {
        top:    last_swing_high,
        bottom: last_swing_low,
        mid50:  (last_swing_high + last_swing_low) / 2
    }

    range = box.top - box.bottom

    // Los niveles Fibonacci se calculan desde la perspectiva de la entrada
    IF trend == BULLISH THEN
        // En BUY: el precio retrocede hacia abajo, los fib van desde el top hacia abajo
        box.fib618 = box.top - range * 0.618
        box.fib764 = box.top - range * 0.764
    ELSE
        // En SELL: el precio retrocede hacia arriba, los fib van desde el bottom hacia arriba
        box.fib618 = box.bottom + range * 0.618
        box.fib764 = box.bottom + range * 0.764

    RETURN box
```

---

## Módulo 4 — Detectar rechazo en zona clave

```
FUNCTION detect_rejection(candle, zone_price, trend) -> Boolean

    // Tolerancia: el precio debe haberse acercado lo suficiente a la zona
    TOLERANCE = (candle.high - candle.low) * 0.3   // 30% del rango de la vela

    price_touched_zone = ABS(candle.low - zone_price) <= TOLERANCE   // para BUY
                      OR ABS(candle.high - zone_price) <= TOLERANCE  // para SELL

    IF NOT price_touched_zone THEN
        RETURN FALSE

    // Evaluar tipo de rechazo según la vela
    body       = ABS(candle.close - candle.open)
    full_range = candle.high - candle.low
    lower_wick = MIN(candle.open, candle.close) - candle.low
    upper_wick = candle.high - MAX(candle.open, candle.close)

    IF trend == BULLISH THEN
        // Pin bar / martillo: mecha inferior larga, cierre alcista
        is_pin_bar = lower_wick > body * 2 AND candle.close > candle.open

        // Vela envolvente: el cuerpo actual cubre totalmente el cuerpo anterior
        is_engulfing = candle.close > candle.open                       // vela alcista
                   AND candle.open  < MIN(prev_candle.open, prev_candle.close)
                   AND candle.close > MAX(prev_candle.open, prev_candle.close)

        // Mecha larga con cierre por encima de la zona
        is_wick_rejection = lower_wick > full_range * 0.6 AND candle.close > zone_price

        RETURN is_pin_bar OR is_engulfing OR is_wick_rejection

    ELSE IF trend == BEARISH THEN
        is_pin_bar = upper_wick > body * 2 AND candle.close < candle.open

        is_engulfing = candle.close < candle.open                       // vela bajista
                   AND candle.open  > MAX(prev_candle.open, prev_candle.close)
                   AND candle.close < MIN(prev_candle.open, prev_candle.close)

        is_wick_rejection = upper_wick > full_range * 0.6 AND candle.close < zone_price

        RETURN is_pin_bar OR is_engulfing OR is_wick_rejection

    RETURN FALSE
```

---

## Módulo 5 — Detectar Señal A (retroceso al 50%)

```
FUNCTION detect_signal_A(candles[], box, trend) -> Signal OR NULL

    last_candle = candles[-1]
    prev_candle = candles[-2]

    // Evaluar según dirección
    IF trend == BULLISH THEN
        // Invalidación primero: si cierra más allá del 0.764, estructura rota
        IF last_candle.close < box.fib764 THEN
            RETURN NULL

        // El precio debe tocar la zona del 50% y cerrar por encima (rechazo)
        price_in_zone = last_candle.low <= box.mid50 AND last_candle.close >= box.mid50

    ELSE IF trend == BEARISH THEN
        IF last_candle.close > box.fib764 THEN
            RETURN NULL

        price_in_zone = last_candle.high >= box.mid50 AND last_candle.close <= box.mid50

    ELSE
        RETURN NULL

    IF NOT price_in_zone THEN
        RETURN NULL

    // Verificar rechazo en la zona
    rejection = detect_rejection(last_candle, box.mid50, trend)

    IF NOT rejection THEN
        RETURN NULL

    // Construir la señal
    IF trend == BULLISH THEN
        entry = box.mid50
        sl    = box.bottom
    ELSE
        entry = box.mid50
        sl    = box.top

    RETURN Signal {
        type:        SIGNAL_A,
        direction:   trend,
        entry_price: entry,
        sl_price:    sl,
        box:         box,
        timestamp:   last_candle.timestamp
    }
```

---

## Módulo 6 — Detectar Señal B (ruptura + cruce de MM)

```
FUNCTION detect_signal_B(candles[], box, trend, ma500_values[]) -> Signal OR NULL

    last_candle = candles[-1]
    prev_candle = candles[-2]
    last_ma500  = ma500_values[-1]
    prev_ma500  = ma500_values[-2]

    IF trend == BULLISH THEN
        // Ruptura: precio cierra por encima del techo de la caja
        box_breakout = prev_candle.close <= box.top AND last_candle.close > box.top

        // Cruce de MM: precio cruza por encima de la MM500 en la misma vela o la anterior
        ma_cross = last_candle.close > last_ma500 AND prev_candle.close <= prev_ma500

    ELSE IF trend == BEARISH THEN
        box_breakout = prev_candle.close >= box.bottom AND last_candle.close < box.bottom
        ma_cross     = last_candle.close < last_ma500 AND prev_candle.close >= prev_ma500

    // Ambas condiciones obligatorias
    IF NOT (box_breakout AND ma_cross) THEN
        RETURN NULL

    IF trend == BULLISH THEN
        entry = last_candle.close
        sl    = box.bottom
    ELSE
        entry = last_candle.close
        sl    = box.top

    RETURN Signal {
        type:        SIGNAL_B,
        direction:   trend,
        entry_price: entry,
        sl_price:    sl,
        box:         box,
        timestamp:   last_candle.timestamp
    }
```

---

## Módulo 7 — Calcular lotaje

```
FUNCTION calculate_lot_size(capital, sl_price, entry_price, point_value) -> Float

    sl_points = ABS(entry_price - sl_price)

    IF sl_points == 0 THEN
        RETURN ERROR "SL no puede ser igual a la entrada"

    risk_amount = capital * 0.01   // 1% del capital

    lot_size = risk_amount / (sl_points * point_value)

    RETURN ROUND(lot_size, 2)

// NOTE: point_value varía por instrumento.
// XAUUSD: 1 punto = 1 USD por 0.01 lote (aprox.)
// EURUSD: 1 pip = 10 USD por lote estándar
// Debe consultarse por instrumento antes de operar.
```

---

## Módulo 8 — Entradas fragmentadas

```
FUNCTION build_fragmented_entries(signal, capital, point_value) -> List<Order>

    box   = signal.box
    trend = signal.direction

    IF trend == BULLISH THEN
        levels = [box.mid50, box.fib618, box.fib764]
        sl     = box.bottom
    ELSE
        levels = [box.mid50, box.fib618, box.fib764]
        sl     = box.top

    // Dividir el riesgo total (1%) en 3 partes iguales
    risk_per_entry = capital * 0.01 / 3

    orders = []
    FOR level IN levels
        sl_points = ABS(level - sl)
        lot = calculate_lot_size_from_risk(risk_per_entry, sl_points, point_value)
        orders.append(Order {
            entry: level,
            sl:    sl,
            lot:   lot,
            type:  BUY_LIMIT IF trend == BULLISH ELSE SELL_LIMIT
        })

    RETURN orders

// NOTE: Si el precio cierra más allá del 0.764, cancelar todas las órdenes pendientes.
```

---

## Módulo 9 — Motor principal

```
FUNCTION run_detector(candles_4H[], candles_1H[], capital, point_value) -> List<Signal>

    signals = []

    // --- FILTRO DE HORARIO ---
    current_hour = NOW().hour
    in_london  = current_hour >= 9  AND current_hour < 10
    in_new_york = (current_hour == 15 AND current_minute >= 30) OR (current_hour == 16 AND current_minute <= 30)  // 15:30–16:30

    IF NOT (in_london OR in_new_york) THEN
        LOG "Fuera de horario operativo. No se buscan señales."
        RETURN []

    // --- TENDENCIA (basada en 4H) ---
    ma500_4H = calculate_MA500(candles_4H)
    trend    = get_trend(candles_4H, ma500_4H)

    IF trend == UNDEFINED THEN
        LOG "Tendencia no definida. No operar."
        RETURN []

    // --- CONSTRUIR CAJA (en 1H para mayor precisión) ---
    ma500_1H = calculate_MA500(candles_1H)
    box      = build_box(candles_1H, trend)

    // --- BUSCAR SEÑALES ---
    signal_a = detect_signal_A(candles_1H, box, trend)
    IF signal_a != NULL THEN
        signal_a.lot = calculate_lot_size(capital, signal_a.sl_price, signal_a.entry_price, point_value)
        signals.append(signal_a)

    signal_b = detect_signal_B(candles_1H, box, trend, ma500_1H)
    IF signal_b != NULL THEN
        signal_b.lot = calculate_lot_size(capital, signal_b.sl_price, signal_b.entry_price, point_value)
        signals.append(signal_b)

    RETURN signals
```

---

## Módulo 10 — Gestión post-entrada (trailing SL)

```
FUNCTION manage_open_trade(trade, candles[], trend) -> TradeAction

    // Una vez en trade, evaluar en cada nueva vela

    last_candle = candles[-1]

    // 1. Mover SL a breakeven cuando el precio avanza
    IF trade.sl < trade.entry AND trend == BULLISH AND last_candle.close > trade.entry THEN
        trade.sl = trade.entry
        RETURN UPDATE_SL(trade.entry)

    IF trade.sl > trade.entry AND trend == BEARISH AND last_candle.close < trade.entry THEN
        trade.sl = trade.entry
        RETURN UPDATE_SL(trade.entry)

    // 2. Detectar nueva caja formada
    new_box = build_box(candles, trend)

    IF new_box != current_box THEN
        // Mover SL al extremo de la nueva caja (a favor del trade)
        IF trend == BULLISH THEN
            new_sl = new_box.bottom
        ELSE
            new_sl = new_box.top

        // Solo mover si mejora (protege más)
        IF (trend == BULLISH AND new_sl > trade.sl) OR
           (trend == BEARISH AND new_sl < trade.sl) THEN
            RETURN UPDATE_SL(new_sl)

    // 3. Detectar cambio de tendencia → cerrar
    new_trend = get_trend(candles, calculate_MA500(candles))
    IF new_trend != trend THEN
        RETURN CLOSE_TRADE("Cambio de tendencia detectado")

    RETURN HOLD
```

---

## Notas de implementación futura

- **Fuente de datos**: necesita API con datos OHLC históricos y en tiempo real (ej. MetaTrader, TradingView API, OANDA, Alpaca).
- **Timeframes recomendados**: detección en 4H + 1H. Confirmación de entrada en 15M.
- **Instrumentos prioritarios**: XAUUSD, EURUSD, índices con alta liquidez.
- **Parámetro `SWING_LOOKBACK`**: ajustar según timeframe. En 4H puede ser 5–10 velas. En 1H, 3–5.
- **Alertas**: el sistema debería emitir alertas (no ejecutar automáticamente) para que el trader confirme visualmente el rechazo.
- **Filtro de noticias**: integrar calendario económico (ej. ForexFactory API) para bloquear señales en ventanas de alta volatilidad.
