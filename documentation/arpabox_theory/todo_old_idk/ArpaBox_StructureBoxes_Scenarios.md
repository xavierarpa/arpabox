# ArpaBox Structure Boxes v1 — Breakout Logic

> Technical reference for the Structure Engine (integrated in `ArpaBox_Indicator.pine`, Pine Script v5).
> Last updated: 30/03/2026

---

## 1. Fundamental Principle

**A box is only created when there is a BREAKOUT.**

- Bullish breakout = HH that surpasses the active box ceiling (`ph > activeTop`)
- Bearish breakout = LL that pierces the active box floor (`pl < activeBot`)
- If there is NO active box (frozen or na) → any HH/LL creates the first one

**Everything that occurs WITHIN the box (HH, LH, HL, LL that don't break) are retraces.**

---

## 2. Box Lifecycle

```
STEP 1 → An active box exists (or none at start)
            │
STEP 2 → Pivots appear → accumulate as retraces
            │
STEP 3 → An HH or LL BREAKS the box range
            │
STEP 4 → The old box freezes
            │
STEP 5 → New box is created:
            • Top/Bottom = breakout + selected retrace
            • Left = TIME of the selected retrace
            • Right = extends until the next breakout
            │
STEP 6 → Reset retraces → back to STEP 2
```

---

## 3. Box Dimensions

### Bull Box (bullish breakout: HH > activeTop)
| Dim | Value | Source |
|-----|-------|--------|
| **Top** | Breakout HH | `ph` |
| **Bottom** | Selected retrace low | `f_selectRet(retHL)`, fallback `swL` |
| **Left** | Retrace low time | `f_selectRetT(retHL)`, fallback `swLt` |
| **Right** | Extended bar by bar | Until breakout or freeze |

### Bear Box (bearish breakout: LL < activeBot)
| Dim | Value | Source |
|-----|-------|--------|
| **Top** | Selected retrace high | `f_selectRet(retLH)`, fallback `swH` |
| **Bottom** | Breakout LL | `pl` |
| **Left** | Retrace high time | `f_selectRetT(retLH)`, fallback `swHt` |
| **Right** | Extended bar by bar | Until breakout or freeze |

---

## 4. Retrace Modes (`i_retMode`)

Applies to both types. Selects which retrace defines the left border and the value opposite to the breakout.

### For Bull Box (among pivot lows: HL and LL)
| Mode | Selection |
|------|-----------|
| **First** | 1st pivot low after last breakout |
| **Last** | Last pivot low before current breakout |
| **Deepest** | Pivot low with lowest value |

### For Bear Box (among pivot highs: LH and HH)
| Mode | Selection |
|------|-----------|
| **First** | 1st pivot high after last breakout |
| **Last** | Last pivot high before current breakout |
| **Deepest** | Pivot high with highest value |

---

## 5. Structure Classification (ZigZag)

| Event | Condition | Role in boxes |
|--------|-----------|--------------|
| **HH** | ph > previous swH | Breakout if > activeTop. If not → retrace high |
| **LH** | ph ≤ previous swH | Always retrace high |
| **HL** | pl > previous swL | Always retrace low |
| **LL** | pl ≤ previous swL | Breakout if < activeBot. If not → retrace low |

> **Key:** The HH/LH/HL/LL classification is independent of whether it creates a box. It only creates a box if it's a BREAKOUT of the active range.

---

## 6. Breakout Condition (`canBreak`)

```
canBreak = boxFrozen OR na(activeBox) OR (HH: ph > activeTop / LL: pl < activeBot)
```

- `boxFrozen = true` → no active box → any HH/LL creates a box
- `na(activeBox)` → no box was ever created → creates the first one
- `ph > activeTop` → HH surpasses the box → bullish breakout
- `pl < activeBot` → LL pierces the box → bearish breakout

**If `canBreak = false`** → the HH/LL is just a retrace within the box.

---

## 7. What Happens at Each Event

### Pivot High (HH/LH)

| Case | canBreak | Action |
|------|----------|--------|
| Alternating HH | Yes | Freeze old box → create bull box → reset retraces |
| Alternating HH | No | Track in `retLH` (retrace high) |
| Alternating LH | — | Track in `retLH` (retrace high) |
| Consecutive HH (replaces zigzag) | Yes + box exists | REPLACE bull box (same base, new top) |
| Consecutive HH | Yes + no box | CREATE new bull box from retrace |
| Consecutive HH | No | Track in `retLH` |
| Consecutive LH | — | Track in `retLH` |
| High ignored by zigzag | — | Track in `retLH` |

### Pivot Low (LL/HL)

| Case | canBreak | Action |
|------|----------|--------|
| Alternating LL | Yes | Freeze old box → create bear box → reset retraces |
| Alternating LL | No | Track in `retHL` (retrace low) |
| Alternating HL | — | Track in `retHL` (retrace low) |
| Consecutive LL (replaces zigzag) | Yes + box exists | REPLACE bear box (same base, new bottom) |
| Consecutive LL | Yes + no box | CREATE new bear box from retrace |
| Consecutive LL | No | Track in `retHL` |
| Consecutive HL | — | Track in `retHL` |
| Low ignored by zigzag | — | Track in `retHL` |

---

## 8. Extension and Freezing

**Each bar (active non-frozen box):**
1. Extends `right` of box + 50% line
2. If `high > activeTop` or `low < activeBot` → freeze (price freeze)

**When creating a new box:**
- The previous box is frozen first (structure freeze)

---

## 9. Consecutive Replacement

When consecutive HH (HIGH→HIGH without LOW) makes a breakout:
- If bull box already active → **delete** and **recreate** with same base (`boxBaseVal`/`boxBaseT`) + new top
- If no box → create new from retrace (like alternating)

Same for consecutive LL:
- Delete and recreate with same base + new bottom

---

## 10. Retrace Reset

`retHL` and `retLH` are reset ONLY when a **new box is created** (breakout).

NOT reset on: LH, HL, HH/LL without breakout, consecutives, ignored pivots.

This accumulates retraces between consecutive breakouts.

---

## 11. Diagram: Complete Cycle

```
  ┌─────────── BULL BOX ──────────┐    ┌─── BULL BOX (new) ────
  │                               │    │
  │  ┌top=HH₁────────────────┐   │    │  ┌top=HH₂──────────
  │  │                        │   │    │  │
  │  │   LH    HL₂   LH      │   │    │  │
  │  │  / \   / \   / \      │   │    │  │
  │  │ /   \ /   \ /   \     │   │    │  │
  │  │HL₁   X     X     \    │   │    │  │
  │  │                    \   │   │    │  │
  │  └bot=retrace──────────└──┘   │    │  └bot=HL₂──────────
  │                               │    │
  │  left=HL₁(time)        freeze│    │  left=HL₂(t) 
  └───────────────────────────────┘    └────────────────────

  HH₁: created the original box
  HL₁, HL₂: retraces (pivot lows within the box)
  HH₂: breakout (HH₂ > activeTop=HH₁) → freeze old box → create new
  New box: bottom = selected retrace, left = retrace time
```

---

## 12. Decision Tree

```
PIVOT HIGH
├── dir == 0 → Init (no box)
├── dir == -1 (alternating LOW→HIGH)
│   ├── HH
│   │   ├── canBreak = true → BULL BOX + reset retraces
│   │   └── canBreak = false → track in retLH
│   └── LH → track in retLH
└── dir == 1 (consecutive HIGH→HIGH)
    ├── ph ≥ swH
    │   ├── HH
    │   │   ├── canBreak + active box → REPLACE bull box
    │   │   ├── canBreak + no box → CREATE bull box
    │   │   └── no canBreak → track in retLH
    │   └── LH → track in retLH
    └── ph < swH → track in retLH

PIVOT LOW
├── dir == 0 → Init (no box)
├── dir == 1 (alternating HIGH→LOW)
│   ├── LL
│   │   ├── canBreak = true → BEAR BOX + reset retraces
│   │   └── canBreak = false → track in retHL
│   └── HL → track in retHL
└── dir == -1 (consecutive LOW→LOW)
    ├── pl ≤ swL
    │   ├── LL
    │   │   ├── canBreak + active box → REPLACE bear box
    │   │   ├── canBreak + no box → CREATE bear box
    │   │   └── no canBreak → track in retHL
    │   └── HL → track in retHL
    └── pl > swL → track in retHL
```

---

## 13. Example: HH that is NOT a Breakout

```
Active bull box: top=5020 (HH₁), bot=5010 (retrace HL)

Within the box:
  LH @ 5018  → retrace high (5018 < 5020 = activeTop → no breakout)
  HL @ 5012  → retrace low
  HH @ 5015  → 5015 > swH but 5015 < 5020 → NOT breakout → retrace high
  HL @ 5011  → retrace low

Eventually:
  HH @ 5025  → 5025 > 5020 = activeTop → BREAKOUT → new bull box
  New box: top=5025, bot=retrace(selected HL), left=time(selected HL)
```

---

## 14. Pine v5 Notes

- UDT `RetState` groups 6 retrace vars → passed by reference → functions modify it directly.
- `f_selectRet` returns the VALUE of the selected retrace (with fallback).
- `f_selectRetT` returns the TIME of the selected retrace (with fallback).
- `xloc.bar_time` for boxes/lines. `bar_index` for labels.
- Consecutive HH/LL that replace in zigzag reuse `boxBaseVal`/`boxBaseT` when replacing box.
