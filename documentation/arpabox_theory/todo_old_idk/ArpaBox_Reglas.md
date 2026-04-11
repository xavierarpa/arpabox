# Arpa Box — Trading Rules

## Before opening any trade

- [ ] Am I within valid hours? → **09:00–10:00** (London) or **15:30–16:30** (New York)
- [ ] Are there important upcoming news? (CPI, FOMC, Powell) → If yes, **do not trade**
- [ ] Am I in an optimal mental state? → If not, **do not trade**

---

## Step 1 — Identify the trend (4H → 1H → 15M)

### Timeframe hierarchy

| Timeframe | Function |
|---|---|
| **4H** | Determine the macro trend (MA500 + highs/lows structure) |
| **1H** | Build the box and detect entry levels |
| **15M** | Confirm the rejection/entry signal with precision |

1. Open the pair on **4H**. Locate the **MA500**.
2. Is price **above**? → Only **BUY**.  
   Is price **below**? → Only **SELL**.
3. Confirm that price has been creating **highs and lows in the same direction**.
4. Switch to **1H** to define the box. Switch to **15M** only to confirm the rejection candle.

> If the trend is not clear → **do not trade**.

---

## Step 2 — Draw the Box

1. Identify the **last relevant high** and the **last relevant low**.
2. Draw a rectangle between both extremes → that is the **Box**.
3. Mark the **50% level** (vertical midpoint of the box).
4. Add Fibonacci levels within the box: **0.5 / 0.618 / 0.764**.

---

## Step 3 — Wait for the signal

Only enter if one of these two occurs:

### Signal A — Retrace to 50% *(the main one)*
- Price has broken in the trend direction and now **retraces toward the 50%** of the box.
- Wait for price to reach that zone and show **rejection**. Valid rejection signals:

| Signal | What it means |
|---|---|
| **Candle with long wick** at 50% | Price tried to pass but was rejected with force. The wick shows where orders were. |
| **Engulfing candle** in trend direction | A large candle that "engulfs" the previous one, indicates buyers/sellers took control in that zone. |
| **Pin bar / hammer** pointing toward the trend | Long tail toward the retrace, close in favor. The market tested the level and rejected it. |
| **Candle close outside 50%** after touching it | Price entered the zone but closed above (BUY) or below (SELL), showing the level held. |

> What is **not** rejection: price simply arrives at 50% and stops without clear reaction. If there is no candle with defined structure, **do not enter**. Wait for the next candle.

### Signal B — Breakout + MA cross
- Price **breaks the box extreme** in trend direction **and** crosses the MA500.
- Both conditions must be met. One alone is not enough.

> If no signal occurs → **do not trade. Wait for the next box.**

---

## Step 4 — Calculate SL and lot size

1. **SL goes at the opposite extreme of the box** (floor for BUY, ceiling for SELL).
2. Calculate the distance in points between your entry and SL.
3. Calculate lot size so that distance equals **1% of your capital**:

$$\text{Lot size} = \frac{\text{Capital} \times 0.01}{\text{SL points} \times \text{point value}}$$

> Never risk more than 1%. Never.

---

## Step 5 — Enter

### Simple entry
- Place the order at the **50%** (Signal A) or at the confirmed breakout (Signal B).

### Fragmented entry *(optional, greater precision)*
Split the 1% risk into **3 staggered orders**:
- Order 1 → at **0.5**
- Order 2 → at **0.618**
- Order 3 → at **0.764**

If price only touches 0.5 and leaves, you have at least one entry. If it deepens further, you improve the average price. If no entry triggers, there is no loss.

> If a candle **closes beyond 0.764** → entry invalidated. Cancel orders.

---

## Step 6 — Trade management

### When price moves in your favor
1. **Move SL to entry (breakeven)** → risk-free trade.
2. When a **new box** forms → move SL to the extreme of that new box.

### When to exit
- **Conservative option**: close when price breaks the ceiling/floor of the current box.
- **Pro-trend option**: keep open while the trend continues and MA500 supports. Automatic exit via SL.

---

## Non-negotiable rules

| Forbidden | Why |
|---|---|
| Trading against MA500 | You're going against institutional flow |
| Trading outside hours | The move lacks real volume |
| Trading on 1M | Pure noise, emotional decisions |
| Rescuing bad trades | A bad entry must be closed, not defended |
| More than 3 trades per day | More trades = more mistakes, not more gains |
| Entering without Signal A or B | Without a signal there is no statistical edge |

---

## Trend change signals *(stop trading in that direction)*

- Price breaks the extreme of the last box in the opposite direction.
- MA500 flattens or turns.
- Stops creating highs/lows in the same direction.

When this occurs → **wait for new structure before trading**.

---

## Immediate trade invalidation

If any of these conditions occurs **after placing orders but before they execute**, cancel all:

- Price **closes beyond 0.764** → retrace structure is broken.
- **MA500 is crossed against** (price passes to the other side of the MA on 4H).
- **High-impact news** enters within a 30-minute window.
- **Spread spikes** above 2× the normal spread for the pair.

> Canceling is not losing. It is preserving capital for the next valid opportunity.
