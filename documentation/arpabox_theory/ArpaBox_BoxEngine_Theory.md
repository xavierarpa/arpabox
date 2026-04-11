# ArpaBox — BoxEngine: Complete Theory

> Reference document based on the current implementation of `BoxEngine.pine` (Pine Script v5).
> Previous `.md` files (pseudocode, rules) may be outdated. **This file is the source of truth.**

---

## 1. What is a Box?

A **box** is a price zone where the market stopped making new extremes and retraced: **consolidation**.

The BoxEngine detects these zones autonomously and classifies them in three phases:

| Phase | Color | Meaning |
|-------|-------|---------|
| **BUILDING** | Purple | A swing was detected; the box is forming, edges may expand |
| **CONFIRMED** | Blue | Price retraced enough; valid consolidation zone, awaiting breakout |
| **BROKEN** | Gray | A wick breached an edge; the box freezes and the next one is born |

Each box **is born from a swing** (pivot) and **dies when a wick pierces one of its edges**. At that instant it freezes and the next box is born, chaining the cycle infinitely.

---

## 2. State Machine

```
NONE ──→ BUILDING ──→ CONFIRMED ──→ BROKEN ─┐
  ▲                                           │
  └───────────────────────────────────────────┘
```

- **NONE → BUILDING**: A swing low or swing high is detected.
- **BUILDING → CONFIRMED**: The lock activates and the wick retraces to the confirmation level.
- **CONFIRMED → BROKEN**: A wick pierces the top or bottom.
- **BROKEN → BUILDING**: A new box is immediately created (continuation or reversal).

> There is no direct BUILDING → BROKEN transition. A box must always be confirmed before it can break.

---

## 3. Key Design Decisions

### 3.1 Wicks vs Close

Price has two layers:

**Wick (high / low)**: Represents the actual reach of price in the bar. It is the maximum territory touched. Used for:

- Defining box edges (`bx_top` / `bx_bottom`)
- Evaluating if price retraced to `confirmLvl` (confirmation)
- Detecting breakout (break)

> A wick that pierces an edge IS a real break of the level, even if price closes inside.

**Close**: Represents where the market "accepted" price at the end of the bar. It is the consensus. Used **only** for:

- `bx_extreme`: the highest/lowest close, which will serve as anchor for the next box in case of **reversal**.

> Close is more stable than the wick as a reference point to start the next box.

### 3.2 Lock — When the extreme "stopped advancing"

The lock activates when `lookback` bars pass without the **edge** (high/low) expanding.

Fundamental rule: **only edge expansion resets the lock**.

- A bar can make a new extreme close (exceeds the previous close) but its wick NOT exceed the current edge.
- If close reset the lock, the box would never confirm in those scenarios.
- The close extreme is passive information for the future anchor; it does not affect consolidation detection.

### 3.3 Freeze after CONFIRMED

Once confirmed, the box **stops growing** visually and logically. It only awaits breakout.

If live update kept expanding edges, the box would absorb all subsequent price action, losing its meaning as a defined consolidation zone.

### 3.4 Continuation vs Reversal

When a box breaks, the next one is born immediately:

| Type | Condition | New box anchor | New box direction |
|------|-----------|----------------|-------------------|
| **Continuation** | Break in the same direction as the box | Deepest retrace (`bx_retrace`) | Same direction |
| **Reversal** | Break against the box direction | Old box extreme (`bx_top` or `bx_bottom`) | Opposite direction |

**Why retrace for continuation?** Because the retrace marks where price found real support/resistance within the consolidation — it's the natural point from which to build the next box.

**Why the extreme for reversal?** Because the ceiling (or floor) of the old box is the logical point from which the market reversed direction.

---

## 4. Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| **Swing Lookback** | `int` | `1` | Bars on each side to detect swing high/low. `1` = most sensitive (3-bar window). Higher values filter noise but miss pivots. |
| **Confirm Ratio** | `float` | `0.50` | Proportion of the range (top − bottom) that price must retrace to confirm. `0.50` = 50%. Lower values confirm faster; higher values require deeper retrace. |

---

## 5. Anatomy of a Box

```
bx_top ─────────────────────────────── upper edge (highest high)
│                                    │
│    bx_confirmLvl ┈┈┈┈┈┈┈┈┈┈┈┈┈┈   │  confirm ratio level (yellow dotted line)
│                                    │
bx_bottom ──────────────────────────── lower edge (lowest low / anchor in DIR_UP)
▲                                    ▲
bx_startIdx                          time (right edge)
```

### State Variables

| Variable | Purpose |
|----------|---------|
| `bx_phase` | Current phase: `PHASE_NONE` (0), `PHASE_BUILDING` (1), `PHASE_CONFIRMED` (2) |
| `bx_dir` | Direction: `DIR_UP` (1) or `DIR_DOWN` (-1) |
| `bx_top` | Upper edge — defined by the highest high (wicks) |
| `bx_bottom` | Lower edge — defined by the lowest low (wicks) |
| `bx_anchor` | Price of the swing that originated the box |
| `bx_extreme` | Most extreme close (for anchor in reversal) |
| `bx_extremeIdx` | Timestamp of the extreme close |
| `bx_confirmLvl` | Confirmation level: `top - range*ratio` (DIR_UP) or `bottom + range*ratio` (DIR_DOWN) |
| `bx_retrace` | Deepest retrace post-confirmation (for anchor in continuation) |
| `bx_retraceIdx` | Timestamp of the deepest retrace |
| `bx_startIdx` | Timestamp of box start (left edge) |
| `bx_barsSince` | Bars without edge expansion (high/low) |
| `bx_locked` | `true` = edge has not advanced in `lookback` bars |

---

## 6. Phases in Detail

### 6.1 PHASE_NONE — Find Anchor

The box needs a point of origin: a **pivot** (swing).

- **Swing low** = low of the central bar is the lowest in a window of `2*lookback + 1` bars → generates `DIR_UP` box.
- **Swing high** = high of the central bar is the highest in the window → generates `DIR_DOWN` box.

The swing is detected `lookback` bars in the **past** (not at the current bar), because we need the subsequent bars to confirm it is a local minimum/maximum. This introduces an inherent and unavoidable delay.

**Ambiguous case**: If swing low AND swing high are detected at the same bar, both are ignored — there is no clear direction.

**Initialization**: When a valid swing is found:
- `bx_top = bx_bottom = bx_anchor = swing price`
- The box is born as a **point** and will grow with the following bars.
- `bx_locked = false`, `bx_barsSince = 0`
- Moves to `PHASE_BUILDING`

### 6.2 PHASE_BUILDING — Expand, Lock, Confirm

The most complex phase. Three sub-steps in strict order each confirmed bar:

#### 6.2a — EXPAND

Two independent trackings:

1. **Edge** (`bxBorderExp`): Did the wick exceed the current edge?
   - `DIR_UP`: `high > bx_top` → `bx_top = high`
   - `DIR_DOWN`: `low < bx_bottom` → `bx_bottom = low`
   - If expanded → affects the lock (resets)

2. **Close Extreme** (`bxNewExt`): Did the close make a new high/low?
   - Recorded to have a stable reference point as future anchor
   - **Does NOT affect the lock**

> A bar can close higher than the previous one (new close extreme) but its wick not exceed the current edge. In that case, the market is NOT pushing beyond known territory — there is no reason to reset the lock.

#### 6.2b — LOCK

```
IF edge expanded → barsSince = 0, locked = false   (reset)
IF edge did NOT expand → barsSince += 1             (advance)

IF barsSince >= lookback → locked = true
```

When `locked = true`, the market has gone `lookback` bars without conquering new territory. The extreme is "locked".

#### 6.2c — CONFIRM

Only evaluated if `locked = true`.

`confirmLvl` is recalculated (may have changed if edge expanded before the lock):

```
DIR_UP:   confirmLvl = top - (top - bottom) * ratio
DIR_DOWN: confirmLvl = bottom + (top - bottom) * ratio
```

Evaluation by wick:

```
DIR_UP:   low <= confirmLvl?   → CONFIRMED
DIR_DOWN: high >= confirmLvl?  → CONFIRMED
```

> Wicks are used, not close, because a wick touching the level already demonstrates that price explored that zone — there was real interest at that price.

Upon confirming:
- Phase moves to `PHASE_CONFIRMED`
- A white dotted vertical line is drawn (visual mark of the exact moment)
- `bx_retrace` is initialized with the current low/high (first anchor candidate)

### 6.3 PHASE_CONFIRMED — Breakout and Transition

The box is confirmed. It no longer grows. It awaits breakout.

#### Step 6: Retrace

While waiting, the **deepest point** price reached is tracked:
- `DIR_UP`: lowest low → `bx_retrace`
- `DIR_DOWN`: highest high → `bx_retrace`

#### Step 7: Detect Breakout

By **wick** (consistent with confirmation):

| Box direction | Break UP (`high > top`) | Break DOWN (`low < bottom`) |
|---------------|------------------------|---------------------------|
| `DIR_UP` | **Continuation** (+1) | **Reversal** (-1) |
| `DIR_DOWN` | **Reversal** (-1) | **Continuation** (+1) |

#### Step 8: Transition

Three atomic actions:

**A) Close old box:**
- Fix right edge at the current bar
- Change color to BROKEN (gray)
- Release graphic references (`:= na`) to not modify it further

**B) Create new box:**

| | Continuation (`bxBreak == 1`) | Reversal (`bxBreak == -1`) |
|---|---|---|
| **Anchor** | `bx_retrace` (deepest retrace) | Opposite edge of old box (`bx_top` or `bx_bottom`) |
| **Direction** | Same as previous box | Opposite to previous box |
| **startIdx** | `bx_retraceIdx` | `bx_extremeIdx` |
| **Opposite edge** | High/low of the breakout bar | High/low of the breakout bar |
| **Extreme** | Close of the breakout bar | Close of the breakout bar |

**C) Calculate `confirmLvl`** of the new box.

---

## 7. Live Update (each tick)

Block that executes on **every tick**, not just confirmed bars. Purely visual purpose.

| Phase | Behavior |
|-------|----------|
| **BUILDING** | Right edge extends. Top/bottom expand with current wick (provisional preview). `confirmLvl` is recalculated. |
| **CONFIRMED** | Right edge extends. Top/bottom **do NOT change** — box is vertically frozen. |

> Live update values are provisional. The real logic only operates on confirmed bars (`barstate.isconfirmed`).

---

## 8. Formulas

### Confirmation Level

```
height = top - bottom

DIR_UP:   confirmLvl = top    - height * ratio
DIR_DOWN: confirmLvl = bottom + height * ratio
```

With `ratio = 0.50`, the `confirmLvl` lands exactly at the center of the range: the midpoint of the box.

### Swing Detection

A swing is a local extreme in a window of `2 * lookback + 1` bars:

```
Swing Low:  low[lookback]  == MIN(low[0..2*lookback])
Swing High: high[lookback] == MAX(high[0..2*lookback])
```

Detected with a delay of `lookback` bars (inherent — you need to see what came after to confirm a pivot).

---

## 9. Complete Visual Flow

```
Bar N: Swing low detected
       → BUILDING, anchor = low[lb], top = bottom = anchor
         
Bar N+1..M: Wicks expand top (DIR_UP)
             barsSince resets each time high > bx_top
               
Bar M+1..M+lb: No edge expansion
                barsSince reaches lookback → LOCKED
                  
Bar K: low <= confirmLvl (with lock active)
       → CONFIRMED, white vertical line
       → bx_retrace = current low
         
Bar K+1..P: Price oscillates within the box
            bx_retrace tracks the lowest low
              
Bar P+1: high > bx_top  → BREAK UP (continuation)
         Old box → BROKEN (gray)
         New box: anchor = bx_retrace, dir = DIR_UP
           
         or
           
         low < bx_bottom → BREAK DOWN (reversal)
         Old box → BROKEN (gray)
         New box: anchor = bx_top, dir = DIR_DOWN
```

---

## 10. Visual Elements

| Element | Description |
|---------|-------------|
| **Rectangle (box)** | Box zone. Color by phase (purple/blue/gray). |
| **Yellow dotted line** | `confirmLvl` level. Price must reach this line to confirm. |
| **White dotted vertical line** | Marks the exact bar where confirmation occurred. |

---

## 11. Important Considerations

1. **All logic operates on confirmed bars** (`barstate.isconfirmed`). This prevents temporary intra-bar wicks from triggering transitions.

2. **There is no BUILDING → BROKEN phase**. Every box must be confirmed before it can break.

3. **A box cannot break during BUILDING**. If price reverses violently before confirming, the box stays in BUILDING until (a) it confirms and then breaks, or (b) the script restarts.

4. **The `lookback` bar delay in swing detection is inherent** to the pivot concept. It is not a bug — it is what gives certainty to the turning point.

5. **Chaining is infinite**: each breakout immediately generates a new box, without going through PHASE_NONE. Only the first box on the chart needs to wait for a swing from NONE.
