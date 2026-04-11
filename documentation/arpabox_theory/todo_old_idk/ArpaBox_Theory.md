# Arpa Box Theory — Why it Works

## The Core Logic

The strategy does not predict the market. **It filters noise until the probability is clear**, then enters with minimal risk. Every rule has a mechanical reason.

---

## 1. MA500 — The Macro Filter

The 500-period moving average captures **weeks or months of institutional behavior**. For price to be consistently above it, sustained buying from large players (funds, banks, market makers) is needed.

In information theory terms, the MA500 reduces the outcome entropy: going from 50/50 (maximum uncertainty) to ~55/45 already extracts ~0.007 bits of information per trade. It seems small, but that fraction of a bit is enough for Kelly to generate positive compound growth.

> Trading against the MA500 is trading against the larger capital flow. Not only "the probability drops": mathematically, you invert the sign of your edge and Kelly tells you not to bet anything.

---

## 2. The Box — Equilibrium Zones

After a strong move, the market **consolidates**: participants trade in a range while positions are redistributed. That range = box.

The box is not arbitrary. It is where the market has demonstrated that **both buyers and sellers have interest**. The extremes (ceiling/floor) are levels where one of the two won with force.

---

## 3. The 50% — The Point of Maximum Liquidity

The center of the box is the level of **perceived equilibrium**. Two things happen here:

- **Market orders accumulate**: traders who bought at the floor place more buys if price retraces to "fair price".
- **Stop hunts end here**: market makers move price to this level to collect stops before continuing the trend.

The 50% retrace is the market **recharging energy** in the trend direction. When it bounces from there, those who entered at the extremes push again.

> Fibonacci 0.618 and 0.764 are deeper retraces of the same concept. Deeper = more energy accumulated = better R:R, but only if the structure doesn't break.

---

## 4. SL at the Box Extreme

If price **closes beyond the extreme**, the structure that justified the entry no longer exists. The thesis is invalid. Exiting quickly is rational, not optional.

The **1% of capital** rule ensures no single trade can destroy the account. Additionally:

$$\text{Lot size} = \frac{\text{Capital} \times 0.01}{\text{SL in points} \times \text{point value}}$$

Small physical SL → larger lot size → same risk, greater profit potential.

---

## 5. High Liquidity Hours

During London open (09:00) and New York open (15:30), real volume increases:

- Spreads decrease → entries are more precise.
- Moves are **driven by institutions**, not by speculative noise.
- Outside these hours the market can move randomly. The same structure can fail because there is no real volume to respect it.

---

## 6. No Trading on 1M

In 1 minute each candle is 60 seconds of noise. The spread alone can represent 50% of the SL. The human brain at that speed makes emotional decisions, not rational ones.

---

## 7. Moving SL to Breakeven

Once price advances, the thesis is being fulfilled. Moving the SL to entry **converts the trade into pure asymmetry**: maximum loss = 0, open profit potential while the structure holds.

> Note: the profit is not literally unlimited. It is bounded by trend duration, instrument volatility, and new box formation. But the asymmetry is real: risk drops to zero and potential remains active.

---

## 8. Fragmented Strategy (0.5 / 0.618 / 0.764)

Splitting the 1% risk into 3 staggered entries allows:

- Guaranteeing **at least one entry** if price only touches 0.5 and leaves.
- Improving the **average price** if price deepens further.
- Reducing total loss if the trade is negative (only triggered entries suffer, untriggered ones don't open).

---

## Logical Summary

| Rule | Reason |
|------|--------|
| Only in MA500 direction | Trade with the dominant institutional flow |
| Box from last max/min | Identify the active equilibrium zone |
| Entry at 50% | Highest concentration of orders and liquidity |
| SL at box extreme | If broken, the thesis is invalid |
| 1% of capital | Asymmetry: controlled loss, large potential gain |
| Only at London/NY open | Real volume → directional moves |
| No 1M | Noise > signal on extremely low timeframes |
| SL to BE when advancing | Converts the trade to zero risk |
| Fragmented entries | Ensures minimum entry and improves average price |

---

> **The strategy works because it waits for the market to show its hand before entering, enters where most orders are, and limits damage to a fixed percentage of capital. It does not guess. It confirms.**
>
> **Core principle**: each filter in the system (MA500, box, session, signal) reduces a fraction of the outcome entropy. No individual filter is powerful — but the conditional combination produces enough edge so that, with fractional Kelly and enough trades, geometric growth is statistically inevitable.
