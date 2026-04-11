# Arpa Bubble Box — Internal Fractal Boxes

> Extension of the Arpa Box Engine that builds **sub-boxes within each main box**,
> revealing the fractal structure of price at smaller scales.

---

## 1) Concept

Each main box (the one already built by the Box Engine) contains internal movements
that, by themselves, form smaller boxes. The **Bubble Box** applies the same
box construction logic (anchor → expansion → confirmation) but **within**
the time and price range of the active parent box.

Visually, it's like seeing "bubbles" inside the main box:

```
┌───────────── Main Box (CONFIRMED) ──────────────────┐
│                                                       │
│   ┌─── Bubble 1 ───┐   ┌── Bubble 2 ──┐             │
│   │                 │   │              │              │
│   │    sub-range    │   │  sub-range   │   ...        │
│   │                 │   │              │              │
│   └─────────────────┘   └──────────────┘             │
│                                                       │
└───────────────────────────────────────────────────────┘
```

**Why is it useful?**
- Allows seeing **internal decision zones** without changing timeframes.
- Identifies micro-ranges where price consolidated before moving.
- The 50% levels of each bubble are potential entry/exit points.
- Confirms the validity of the parent box: a healthy box has well-defined bubbles.

---

## 2) Construction Rules

### 2.1) When the bubble engine activates

The bubble engine runs **while the main box is in BUILDING or CONFIRMED phase**.
When the main box breaks (BROKEN) or is discarded (DISCARDED), all active bubbles
within it are finalized.

### 2.2) Independent parameters

Bubbles use their own parameters, typically more sensitive than the parent box:

| Parameter          | Main Box       | Bubble (default) |
|--------------------|----------------|------------------|
| Swing Lookback     | 3              | 1                |
| Confirm Ratio      | 0.50           | 0.50             |
| Min Box Height     | 0.0            | 0.0              |
| Max Build Bars     | 200            | 50               |

**Swing Lookback = 1** for bubbles means they are more reactive to each micro-swing,
capturing smaller and more frequent movements.

### 2.3) Bubble lifecycle

1. **Anchor**: A swing low/high is detected within the time range of the active box.
2. **Expansion**: The bubble grows as price makes new extremes in its direction.
3. **Lock + Confirmation**: After `bubbleLookback` bars without a new extreme, the ceiling locks
   and the retrace is evaluated (same as the main box).
4. **Break**: If price breaks the confirmed bubble, it finalizes and the next one spawns.

### 2.4) Differences from the main box

- Bubbles **do not spawn sub-bubbles** (only 2 levels: main + bubble).
- When the main box transitions from BUILDING → CONFIRMED, bubbles keep running.
- When the main box breaks → all pending bubbles are finalized.
- Bubbles are drawn with more transparent colors and thinner borders to
  visually distinguish them from the parent box.

### 2.5) Direction independence

Bubbles can go in **any direction** within the main box.
An UP box can contain DOWN bubbles (internal pullbacks) and vice versa.
This is precisely what reveals the fractal structure.

---

## 3) Visualization

| Element               | Main Box               | Bubble                        |
|-----------------------|------------------------|-------------------------------|
| BUILDING color        | Purple (75% transp.)   | Light green (85% transp.)     |
| CONFIRMED color       | Blue (70% transp.)     | Teal/cyan (80% transp.)       |
| BROKEN color          | Gray (80% transp.)     | Light gray (90% transp.)      |
| Border                | 1px solid              | 1px dotted                    |
| 50% line              | Yellow dashed          | White dotted (thinner)        |
| Labels                | Tiny size              | None (too much noise)         |

### Toggle

A checkbox input is added: **"Show Bubble Boxes"** (`i_showBubbles`).
When disabled, the bubble engine does not run and nothing internal is drawn.

---

## 4) Implementation (Pine Script)

### 4.1) State Variables

A second set of state variables with `bub_` prefix is needed:

```
var int   bubPhase       = PHASE_NONE
var int   bubDir         = 0
var float bubTop         = na
var float bubBottom      = na
var float bubAnchor      = na
var float bubExtreme     = na
var int   bubExtremeIdx  = na
var float bubConfirmLvl  = na
var float bubRetrace     = na
var int   bubRetraceIdx  = na
var int   bubStartIdx    = na
var int   bubBuildBars   = 0
var int   bubBarsSinceEx = 0
var bool  bubTopLocked   = false
var box   bubBoxDraw     = na
var line  bubMidLine     = na
```

### 4.2) Logic

After processing the main box on each confirmed bar:

```
if (activePhase == BUILDING or activePhase == CONFIRMED) and i_showBubbles
    // Run bubble engine with bubble parameters
    // Same state machine: NONE → BUILDING → CONFIRMED → BROKEN
    // When main box changes to BROKEN/NONE → reset bubble to NONE
```

### 4.3) Reset

When the main box is finalized (BROKEN, DISCARDED, or spawns new):
- If `bubBoxDraw` exists → finalize visually (broken color) or delete
- Reset `bubPhase := PHASE_NONE`

---

## 5) Visual Example

On a 1D ETH chart:

```
Main Box UP: $4,100 → $5,500 (CONFIRMED)
├── Bubble 1 UP:   $4,100 → $4,600 (BROKEN ↑)
├── Bubble 2 UP:   $4,400 → $5,100 (BROKEN ↑)  
├── Bubble 3 DOWN: $5,500 → $4,800 (BROKEN ↓)
└── Bubble 4 UP:   $4,500 → $4,900 (BUILDING...)
```

Each bubble shows how price moved internally before the next impulse.
The 50% of each bubble are zones where price made important decisions.
