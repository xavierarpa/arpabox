# ArpaBox — Components

## Indicator 1: `ArpaBox_Indicator.pine`

### Box Engine (Macro)
Macro-scale box engine. Detects swings (pivots) with configurable lookback and builds boxes that go through phases: **BUILDING → CONFIRMED → BROKEN** (or DISCARDED). Confirmation occurs when price retraces a % of the box range (Confirm Ratio). Once confirmed, if price breaks the opposite extreme, the box moves to BROKEN. Each box has an optional 50% line. Designed to capture wide consolidation/accumulation ranges.

### Bubble Engine (Micro)
Micro-scale bubble engine. Same concept as Box Engine but optimized to create the **smallest possible boxes**. Uses "lock-break" mechanics: once an extreme is locked (lock), the bubble freezes and any new extreme outside the lock is an immediate break, not expansion. Generates chains of tiny bubbles in trends and wider bubbles only in real consolidation. Has auto-confirmation if it exceeds Max Build Bars.

### MA 500
Simple moving average of 500 periods. Used as reference for institutional direction / background trend. If price is above = bullish context; below = bearish context.

---

## Structure Engine (integrated in `ArpaBox_Indicator.pine`)

### ZigZag + Structure Boxes
Main engine of the indicator. Detects pivots (highs/lows) with `ta.pivothigh` / `ta.pivotlow` and classifies them as **HH, HL, LH, LL**. Draws a ZigZag connecting the pivots. When it detects a structural breakout (HH breaks the top of the previous box, or LL breaks the bottom), it creates a **structure box** (bull=teal, bear=red) using the retrace as base. Retrace modes: First / Last / Deepest. Handles both alternating pivots (HIGH→LOW) and consecutive ones (HIGH→HIGH).

### AB Levels (Debug)
Visual debug tool. For each detected pivot (high or low), draws a **horizontal line** at its price that extends until price breaks it. Useful for visualizing liquidity levels and potential points where price will react. Active lines have one color/style and change to another when broken (configurable). Shows where the market "remembers" previous levels.

### Pivot Boxes (Debug)
Visual debug tool. Creates a **yellow box** between each pair of consecutive **opposite** pivots (LOW→HIGH or HIGH→LOW). If consecutive pivots of the same type arrive (HIGH→HIGH), updates step 1 without creating a box. The box extends until price breaks above or below (breakout). Useful for visually comparing these simple boxes with the main engine's structure boxes and detecting where the construction logic fails.

### Raw Pivots (Debug)
Yellow triangles marking each raw pivot detected by `ta.pivothigh` / `ta.pivotlow`, without zigzag filters or classification. Useful for verifying that base detection works correctly.

---

## Quick Summary

| Component | File | Purpose |
|---|---|---|
| Box Engine | Indicator_v1 | Macro boxes (accumulation/distribution) |
| Bubble Engine | Indicator_v1 | Micro boxes (lock-break bubbles) |
| MA 500 | Indicator_v1 | Institutional trend |
| Structure Engine | StructureBoxes_v1 | ZigZag + boxes by structural breakout (HH/LL) |
| AB Levels | StructureBoxes_v1 | Debug: horizontal liquidity levels |
| Pivot Boxes | StructureBoxes_v1 | Debug: boxes between opposite pivots |
| Raw Pivots | StructureBoxes_v1 | Debug: raw pivot marks |
