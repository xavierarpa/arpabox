# Arpa Box — Box Construction Pseudocode

> Goal: define a **mechanical and programmable** logic for building boxes as seen in your images.
> This document only covers box detection/validation, not entries or trade management.

---

## 1) Operational Idea (your formalized logic)

A box is born from an extreme and goes through 3 phases:

1. **Initial anchor**:
   A local extreme (low or high) is detected and the new box starts there.

2. **Height expansion**:
   While price keeps extending against the anchor (if anchor at low, goes up; if anchor at high, goes down), the box increases its height.

3. **Internal retrace validation**:
   The box is validated when sufficient internal retrace appears against the last impulse.
   This threshold is configurable: `confirm_ratio` (example: 0.50 or 0.25).

Interpretation:
- `confirm_ratio = 0.50` requires clearer consolidation.
- `confirm_ratio = 0.25` confirms earlier and avoids missing strong impulses that don't retrace much.

---

## 2) Configurable Parameters

```
BoxConfig {
    swing_lookback: Integer = 3
    min_box_height_points: Float = 0.0

    // Minimum % of internal retrace to confirm box.
    // 0.50 = classic rule; 0.25 = more sensitive.
    confirm_ratio: Float = 0.50

    // To consider a real breakout, not just a touch.
    breakout_buffer_points: Float = 0.0

    // To prevent infinite boxes: max bars in expansion phase.
    max_build_bars: Integer = 200
}
```

---

## 3) Box State Model

```
Enum Direction {
    UP_BOX      // box born from low, grows upward
    DOWN_BOX    // box born from high, grows downward
}

Enum BoxPhase {
    BUILDING,   // forming height
    CONFIRMED,  // validated by internal retrace >= confirm_ratio
    BROKEN      // broken and closed
}

Box {
    id: Integer
    start_index: Integer
    end_index: Integer OR NULL

    direction: Direction
    phase: BoxPhase

    anchor_price: Float     // initial extreme price
    top: Float
    bottom: Float

    // Last extreme reached during BUILDING
    extreme_price: Float
    extreme_index: Integer

    // Confirmation level calculated with confirm_ratio
    confirm_level: Float

    // Internal retrace extreme (tracking during CONFIRMED)
    // For UP_BOX: the lowest point reached after confirmation
    // For DOWN_BOX: the highest point reached after confirmation
    retrace_price: Float
    retrace_index: Integer

    height: Float
    bars_in_build: Integer
}
```

---

## 4) Math Rules by Direction

### 4.1 Bullish Box (UP_BOX)
- Anchor: local low `anchor_price = bottom`.
- Expansion: each new high raises `top`.
- Height: `height = top - bottom`.
- Confirmation: minimum retrace down to

$$confirm\_level = top - height \times confirm\_ratio$$

Confirmed if a candle touches/closes below `confirm_level` without breaking `bottom`.

### 4.2 Bearish Box (DOWN_BOX)
- Anchor: local high `anchor_price = top`.
- Expansion: each new low pushes `bottom` down.
- Height: `height = top - bottom`.
- Confirmation: minimum bounce up to

$$confirm\_level = bottom + height \times confirm\_ratio$$

Confirmed if a candle touches/closes above `confirm_level` without breaking `top`.

---

## 5) State Machine (core)

```
FUNCTION build_boxes(candles[], cfg: BoxConfig) -> List<Box>

    boxes = []
    active_box = NULL

    FOR i FROM 0 TO len(candles)-1
        c = candles[i]

        // A) If no active box, look for initial anchor
        IF active_box == NULL THEN
            anchor = detect_anchor(candles, i, cfg.swing_lookback)
            IF anchor != NULL THEN
                active_box = create_box_from_anchor(anchor, i)
            CONTINUE

        // B) Update active box based on phase
        IF active_box.phase == BUILDING THEN
            update_building_box(active_box, c, i, cfg)

            // Try to confirm by internal retrace
            IF check_confirmation(active_box, c, cfg) THEN
                active_box.phase = CONFIRMED

            // Temporal guardrail
            IF active_box.bars_in_build > cfg.max_build_bars THEN
                finalize_as_unconfirmed(active_box, i)
                boxes.append(active_box)
                active_box = NULL

        ELSE IF active_box.phase == CONFIRMED THEN
            // Track internal retrace while box lives
            update_retrace_tracking(active_box, c, i)

            // Check breakout in BOTH directions
            breakout = check_breakout(active_box, c, cfg)

            IF breakout != NULL THEN
                active_box.phase = BROKEN
                active_box.end_index = i
                boxes.append(active_box)

                // Create new box based on breakout type
                active_box = spawn_next_box(active_box, breakout, c, i)
            ELSE
                // If still inside, visually extend box in time
                extend_box_time(active_box, i)

    // C) Final close if a box was left open
    IF active_box != NULL THEN
        active_box.end_index = len(candles)-1
        boxes.append(active_box)

    RETURN boxes
```

---

## 6) Initial Anchor Detection

```
FUNCTION detect_anchor(candles[], i, lookback) -> Anchor OR NULL

    // A pivot is confirmed when there are candles on both sides.
    // For real-time implementation, this has a delay of lookback bars.
    // NOTE: in backtest you can look "ahead". In live, you can only
    // confirm a swing low/high when lookback bars have passed after the extreme.
    // This is inherent and acceptable: the delay is what gives certainty to the pivot.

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

## 7) Create Box from Anchor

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

    recompute_box_levels(box, confirm_ratio = 0.50) // temporary, updated later with cfg
    RETURN box
```

---

## 8) Update Box in BUILDING Phase

```
FUNCTION update_building_box(box, candle, i, cfg)

    box.bars_in_build += 1

    IF box.direction == UP_BOX THEN
        // While new highs appear, height grows
        IF candle.high > box.top THEN
            box.top = candle.high
            box.extreme_price = candle.high
            box.extreme_index = i

    ELSE // DOWN_BOX
        IF candle.low < box.bottom THEN
            box.bottom = candle.low
            box.extreme_price = candle.low
            box.extreme_index = i

    // Avoid micro-boxes from noise
    box.height = box.top - box.bottom
    IF box.height < cfg.min_box_height_points THEN
        RETURN

    // Recalculate dynamic confirmation level
    recompute_box_levels(box, cfg.confirm_ratio)
```

---

## 9) Internal Retrace Confirmation

```
FUNCTION check_confirmation(box, candle, cfg) -> Boolean

    IF box.height < cfg.min_box_height_points THEN
        RETURN FALSE

    IF box.direction == UP_BOX THEN
        // Sufficient internal retrace from box high
        touched_confirm = candle.low <= box.confirm_level

        // Invalid if breaks anchor downward during BUILDING
        broke_anchor = candle.close < (box.bottom - cfg.breakout_buffer_points)

        RETURN touched_confirm AND NOT broke_anchor

    ELSE // DOWN_BOX
        touched_confirm = candle.high >= box.confirm_level
        broke_anchor = candle.close > (box.top + cfg.breakout_buffer_points)

        RETURN touched_confirm AND NOT broke_anchor
```

---

## 10) Retrace Tracking in CONFIRMED Phase

```
FUNCTION update_retrace_tracking(box, candle, i)

    // Record the deepest point of internal retrace.
    // This will be used as anchor for the next box in case of continuation.

    IF box.direction == UP_BOX THEN
        // In bullish box, retrace goes downward
        IF box.retrace_price == NULL OR candle.low < box.retrace_price THEN
            box.retrace_price = candle.low
            box.retrace_index = i

    ELSE // DOWN_BOX
        // In bearish box, retrace goes upward
        IF box.retrace_price == NULL OR candle.high > box.retrace_price THEN
            box.retrace_price = candle.high
            box.retrace_index = i
```

---

## 11) Confirmed Box Breakout (BOTH directions)

```
Enum BreakoutType { CONTINUATION, FAILURE }

FUNCTION check_breakout(box, candle, cfg) -> BreakoutResult OR NULL

    buffer = cfg.breakout_buffer_points

    IF box.direction == UP_BOX THEN
        // CONTINUATION: price breaks ceiling → trend continues
        IF candle.close > (box.top + buffer) THEN
            RETURN { type: CONTINUATION }

        // FAILURE: price breaks floor → structure invalidated
        IF candle.close < (box.bottom - buffer) THEN
            RETURN { type: FAILURE }

    ELSE // DOWN_BOX
        // CONTINUATION: price breaks floor → trend continues
        IF candle.close < (box.bottom - buffer) THEN
            RETURN { type: CONTINUATION }

        // FAILURE: price breaks ceiling → structure invalidated
        IF candle.close > (box.top + buffer) THEN
            RETURN { type: FAILURE }

    RETURN NULL
```

---

## 12) Chain the Next Box

```
FUNCTION spawn_next_box(old_box, breakout, candle, i) -> Box

    // Two very different cases depending on breakout type:

    IF breakout.type == CONTINUATION THEN
        // Trend continues. The new box is born from the deepest
        // point of the internal retrace of the previous box.
        // This reproduces the "staircase" effect from your images.

        IF old_box.direction == UP_BOX THEN
            // Retrace went downward → anchor at that low
            new_anchor = Anchor {
                type:  LOW,
                price: old_box.retrace_price,
                index: old_box.retrace_index
            }
            // New box = another UP_BOX (same direction)
        ELSE
            new_anchor = Anchor {
                type:  HIGH,
                price: old_box.retrace_price,
                index: old_box.retrace_index
            }
            // New box = another DOWN_BOX (same direction)

    ELSE // FAILURE
        // Structure broken. New box is born from the opposite extreme.

        IF old_box.direction == UP_BOX THEN
            new_anchor = Anchor {
                type:  HIGH,
                price: old_box.top,
                index: old_box.extreme_index
            }
            // New box = DOWN_BOX (opposite direction)
        ELSE
            new_anchor = Anchor {
                type:  LOW,
                price: old_box.bottom,
                index: old_box.extreme_index
            }
            // New box = UP_BOX (opposite direction)

    new_box = create_box_from_anchor(new_anchor, i)
    RETURN new_box
```

---

## 13) Key Pattern Observed in Your Images

Observed pattern:
- Each box forms through **impulse + minimum internal retrace**.
- If there is no sufficient retrace, the box stays in BUILDING (stretches in height).
- When a confirmed box breaks, a new chained box appears in the opposite or continuation direction, creating a staircase-like sequence.

This matches your explanation:
1. Detect initial extreme.
2. Let height expand.
3. Confirm on X% retrace (50% or 25%).

---

## 14) Recommended Robustness Variants

```
// Variant A: Close confirmation (stricter)
touched_confirm = candle.close <= confirm_level   // UP_BOX

inverse for DOWN_BOX

// Variant B: Touch confirmation (more sensitive)
touched_confirm = candle.low <= confirm_level     // UP_BOX

// Variant C: Mixed (recommended)
// At least 1 touch + 1 partial close of acceptance in 2 candles.
```

Practical rule:
- Strong trending market: use `confirm_ratio = 0.25`.
- More balanced market: use `confirm_ratio = 0.50`.

---

## 15) Mini Numerical Example

```
Anchor LOW at 100.0  -> UP_BOX
New high at 108.0
Height = 8.0

If confirm_ratio = 0.50:
confirm_level = 108 - 8*0.50 = 104.0
Confirmed on touch/close at 104.0 or below (without breaking 100.0)

If confirm_ratio = 0.25:
confirm_level = 108 - 8*0.25 = 106.0
Confirmed earlier (more sensitive)

---

## 16) Expected Output Structure

```
[
  {
    "id": 1,
    "direction": "UP_BOX",
    "phase": "BROKEN",
    "anchor": 100.0,
    "top": 108.0,
    "bottom": 100.0,
    "confirm_level": 104.0,
    "retrace": 103.5,
    "start_bar": 10,
    "end_bar": 35
  },
  {
    "id": 2,
    "direction": "UP_BOX",
    "phase": "CONFIRMED",
    "anchor": 103.5,
    "top": 115.0,
    "bottom": 103.5,
    "confirm_level": 109.25,
    "retrace": null,
    "start_bar": 30,
    "end_bar": null
  }
]
```

Each box chains from the retrace of the previous one (continuation) or from its extreme (failure).
This models the staircase visible in the images.
```
