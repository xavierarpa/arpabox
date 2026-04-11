# Arpa Box — Detection System Pseudocode

> This pseudocode describes the complete strategy logic to be implemented
> as an automatic opportunity detection tool.
> System inputs are OHLC candles (Open, High, Low, Close) for a pair/asset.

---

## Required Data Types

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
    top:    Float      // box high
    bottom: Float      // box low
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

## Module 1 — Calculate MA500

```
FUNCTION calculate_MA500(candles[]) -> Float[]

    // Requires at least 500 historical candles
    IF len(candles) < 500 THEN
        RETURN ERROR "Not enough data for MA500"

    ma_values = []

    FOR i FROM 499 TO len(candles) - 1
        sum = 0
        FOR j FROM i-499 TO i
            sum += candles[j].close
        ma_values.append(sum / 500)

    RETURN ma_values
```

---

## Module 2 — Determine the Trend

```
FUNCTION get_trend(candles[], ma500_values[]) -> Enum { BULLISH, BEARISH, UNDEFINED }

    last_close = candles[-1].close
    last_ma500 = ma500_values[-1]

    // Primary condition: price vs MA500
    IF last_close > last_ma500 THEN
        primary_trend = BULLISH
    ELSE IF last_close < last_ma500 THEN
        primary_trend = BEARISH
    ELSE
        RETURN UNDEFINED

    // Secondary condition: highs and lows structure
    // Analyze the last N candles to confirm structure
    N = 20
    recent_candles = candles[-N:]

    highs = [c.high FOR c IN recent_candles]
    lows  = [c.low  FOR c IN recent_candles]

    // Detect if highs and lows follow the same direction
    IF primary_trend == BULLISH THEN
        // Look for Higher Highs (HH) and Higher Lows (HL)
        structure_confirmed = is_ascending_structure(highs, lows)
    ELSE
        // Look for Lower Highs (LH) and Lower Lows (LL)
        structure_confirmed = is_descending_structure(highs, lows)

    IF structure_confirmed THEN
        RETURN primary_trend
    ELSE
        RETURN UNDEFINED

    // NOTE: If UNDEFINED → do not trade. Trend is not clear.
```

---

## Module 3 — Detect and Build the Box

```
FUNCTION build_box(candles[], trend) -> Box

    // We look for the last significant swing high and swing low
    // A swing high = candle whose high is greater than the N candles on each side
    // A swing low  = candle whose low is less than the N candles on each side
    SWING_LOOKBACK = 5   // adjustable per timeframe

    swing_highs = detect_swing_highs(candles, SWING_LOOKBACK)
    swing_lows  = detect_swing_lows(candles, SWING_LOOKBACK)

    // Take the most recent swing of each type
    last_swing_high = swing_highs[-1].high
    last_swing_low  = swing_lows[-1].low

    box = Box {
        top:    last_swing_high,
        bottom: last_swing_low,
        mid50:  (last_swing_high + last_swing_low) / 2
    }

    range = box.top - box.bottom

    // Fibonacci levels are calculated from the entry perspective
    IF trend == BULLISH THEN
        // In BUY: price retraces downward, fibs go from top down
        box.fib618 = box.top - range * 0.618
        box.fib764 = box.top - range * 0.764
    ELSE
        // In SELL: price retraces upward, fibs go from bottom up
        box.fib618 = box.bottom + range * 0.618
        box.fib764 = box.bottom + range * 0.764

    RETURN box
```

---

## Module 4 — Detect Rejection at Key Zone

```
FUNCTION detect_rejection(candle, zone_price, trend) -> Boolean

    // Tolerance: price must have approached the zone close enough
    TOLERANCE = (candle.high - candle.low) * 0.3   // 30% of candle range

    price_touched_zone = ABS(candle.low - zone_price) <= TOLERANCE   // for BUY
                      OR ABS(candle.high - zone_price) <= TOLERANCE  // for SELL

    IF NOT price_touched_zone THEN
        RETURN FALSE

    // Evaluate rejection type based on the candle
    body       = ABS(candle.close - candle.open)
    full_range = candle.high - candle.low
    lower_wick = MIN(candle.open, candle.close) - candle.low
    upper_wick = candle.high - MAX(candle.open, candle.close)

    IF trend == BULLISH THEN
        // Pin bar / hammer: long lower wick, bullish close
        is_pin_bar = lower_wick > body * 2 AND candle.close > candle.open

        // Engulfing candle: current body completely covers previous body
        is_engulfing = candle.close > candle.open                       // bullish candle
                   AND candle.open  < MIN(prev_candle.open, prev_candle.close)
                   AND candle.close > MAX(prev_candle.open, prev_candle.close)

        // Long wick with close above zone
        is_wick_rejection = lower_wick > full_range * 0.6 AND candle.close > zone_price

        RETURN is_pin_bar OR is_engulfing OR is_wick_rejection

    ELSE IF trend == BEARISH THEN
        is_pin_bar = upper_wick > body * 2 AND candle.close < candle.open

        is_engulfing = candle.close < candle.open                       // bearish candle
                   AND candle.open  > MAX(prev_candle.open, prev_candle.close)
                   AND candle.close < MIN(prev_candle.open, prev_candle.close)

        is_wick_rejection = upper_wick > full_range * 0.6 AND candle.close < zone_price

        RETURN is_pin_bar OR is_engulfing OR is_wick_rejection

    RETURN FALSE
```

---

## Module 5 — Detect Signal A (retrace to 50%)

```
FUNCTION detect_signal_A(candles[], box, trend) -> Signal OR NULL

    last_candle = candles[-1]
    prev_candle = candles[-2]

    // Evaluate based on direction
    IF trend == BULLISH THEN
        // Invalidation first: if closes beyond 0.764, structure broken
        IF last_candle.close < box.fib764 THEN
            RETURN NULL

        // Price must touch the 50% zone and close above (rejection)
        price_in_zone = last_candle.low <= box.mid50 AND last_candle.close >= box.mid50

    ELSE IF trend == BEARISH THEN
        IF last_candle.close > box.fib764 THEN
            RETURN NULL

        price_in_zone = last_candle.high >= box.mid50 AND last_candle.close <= box.mid50

    ELSE
        RETURN NULL

    IF NOT price_in_zone THEN
        RETURN NULL

    // Verify rejection at the zone
    rejection = detect_rejection(last_candle, box.mid50, trend)

    IF NOT rejection THEN
        RETURN NULL

    // Build the signal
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

## Module 6 — Detect Signal B (breakout + MA cross)

```
FUNCTION detect_signal_B(candles[], box, trend, ma500_values[]) -> Signal OR NULL

    last_candle = candles[-1]
    prev_candle = candles[-2]
    last_ma500  = ma500_values[-1]
    prev_ma500  = ma500_values[-2]

    IF trend == BULLISH THEN
        // Breakout: price closes above the box ceiling
        box_breakout = prev_candle.close <= box.top AND last_candle.close > box.top

        // MA cross: price crosses above MA500 in the same candle or the previous one
        ma_cross = last_candle.close > last_ma500 AND prev_candle.close <= prev_ma500

    ELSE IF trend == BEARISH THEN
        box_breakout = prev_candle.close >= box.bottom AND last_candle.close < box.bottom
        ma_cross     = last_candle.close < last_ma500 AND prev_candle.close >= prev_ma500

    // Both conditions mandatory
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

## Module 7 — Calculate Lot Size

```
FUNCTION calculate_lot_size(capital, sl_price, entry_price, point_value) -> Float

    sl_points = ABS(entry_price - sl_price)

    IF sl_points == 0 THEN
        RETURN ERROR "SL cannot be equal to entry"

    risk_amount = capital * 0.01   // 1% of capital

    lot_size = risk_amount / (sl_points * point_value)

    RETURN ROUND(lot_size, 2)

// NOTE: point_value varies per instrument.
// XAUUSD: 1 point = 1 USD per 0.01 lot (approx.)
// EURUSD: 1 pip = 10 USD per standard lot
// Must be checked per instrument before trading.
```

---

## Module 8 — Fragmented Entries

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

    // Split total risk (1%) into 3 equal parts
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

// NOTE: If price closes beyond 0.764, cancel all pending orders.
```

---

## Module 9 — Main Engine

```
FUNCTION run_detector(candles_4H[], candles_1H[], capital, point_value) -> List<Signal>

    signals = []

    // 1. Calculate MA500 on 4H
    ma500 = calculate_MA500(candles_4H)

    // 2. Determine trend
    trend = get_trend(candles_4H, ma500)

    IF trend == UNDEFINED THEN
        RETURN []   // No clear trend, do not look for signals

    // 3. Build box on 1H
    box = build_box(candles_1H, trend)

    // 4. Look for Signal A
    signal_a = detect_signal_A(candles_1H, box, trend)
    IF signal_a != NULL THEN
        signals.append(signal_a)

    // 5. If no Signal A, look for Signal B
    IF signal_a == NULL THEN
        ma500_1H = calculate_MA500(candles_1H)
        signal_b = detect_signal_B(candles_1H, box, trend, ma500_1H)
        IF signal_b != NULL THEN
            signals.append(signal_b)

    RETURN signals
```
