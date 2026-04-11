# Expected Value, Edge and Expectancy

> Mathematical foundation to quantify whether a trading system has real edge.

---

## 1. Expected Value

The expected value of a random variable $X$ with $n$ possible outcomes is:

$$E[X] = \sum_{i=1}^{n} p_i \cdot x_i$$

For a binary trade (win or lose):

$$E[\text{trade}] = W \cdot \text{Average gain} - L \cdot \text{Average loss}$$

Where $W$ = win rate, $L = 1 - W$ = loss rate.

### Example

- Win rate: 55%
- Average gain: $200
- Average loss: $100

$$E = 0.55 \times 200 - 0.45 \times 100 = 110 - 45 = +65 \text{ per trade}$$

**If EV is positive, you have edge. If it's negative, the market eats you.**

---

## 2. Edge (Advantage)

The **edge** is the EV normalized by the bet. It's what you keep after the market has taken its share.

$$\text{Edge} = \frac{E[\text{trade}]}{\text{Risk per trade}}$$

For bets with odds $b$:1 and probability of winning $q$:

$$\text{Edge} = bq - p = bq - (1 - q) = q(b + 1) - 1$$

### Edge in the ArpaBox Context

Your edge comes from three sources:
1. **Structural filter** (MA500 + box): eliminates trades with probability < 50%
2. **Timing** (liquidity hours): institutional movements are more predictable
3. **Entry at liquidity zone** (50%): higher concentration of orders

The edge **does not** come from predicting the future. It comes from **trading only when probability is in your favor and rejecting when it's not**.

---

## 3. Expectancy (System Expected Value)

**Expectancy** is the standard measure to evaluate a trading system. It's the EV per dollar risked:

$$\boxed{\text{Expectancy} = W \times R - (1 - W)}$$

Where $R$ = average gain/loss ratio (profit factor per trade).

**Interpretation**: if Expectancy = 0.35, you earn $0.35 for every $1 you risk, in the long run.

### Reference Table

| Win Rate | R:R 1:1 | R:R 1.5:1 | R:R 2:1 | R:R 3:1 |
|---|---|---|---|---|
| 40% | -0.20 | +0.10 | +0.30 | +0.70 |
| 45% | -0.10 | +0.22 | +0.45 | +0.90 |
| 50% | 0.00 | +0.25 | +0.50 | +1.00 |
| 55% | +0.10 | +0.38 | +0.65 | +1.20 |
| 60% | +0.20 | +0.50 | +0.80 | +1.40 |
| 65% | +0.30 | +0.62 | +0.95 | +1.60 |

**ArpaBox estimated** ($W \approx 0.55$, $R \approx 2.0$): Expectancy $= 0.55 \times 2.0 - 0.45 = 0.65$. For every $1 risked, you recover $1.65. The system has considerable margin before reaching zero expectancy ($W_{\min} = 33\%$ for $R = 2$).

**Zoom**: the diagonal where Expectancy = 0 separates profitable systems from losers. With R:R 2:1, you only need 34% win rate to be profitable. With R:R 1:1, you need more than 50%.

---

## 4. Profit Factor

$$\text{Profit Factor} = \frac{\text{Gross gains}}{\text{Gross losses}} = \frac{W \times \text{Average gain}}{L \times \text{Average loss}}$$

| Profit Factor | Interpretation |
|---|---|
| < 1.0 | Losing system |
| 1.0 – 1.5 | Marginal, probably won't survive real costs |
| 1.5 – 2.0 | Good |
| 2.0 – 3.0 | Very good |
| > 3.0 | Excellent (or insufficient sample size) |

---

## 5. Expectancy Per Unit of Time

It's not just about how much you earn per trade, but **how many opportunities you have**:

$$E[\text{system/day}] = \text{Expectancy} \times \text{Risk per trade} \times \text{Trades per day}$$

A system with Expectancy = 0.10 and 10 trades/day is better than one with Expectancy = 0.50 and 1 trade every 3 days.

But beware: more trades = more costs (spread, commissions, slippage) and more mental fatigue.

---

## 6. Law of Large Numbers

EV only manifests in the long run. The Law of Large Numbers (LLN) states:

$$\bar{X}_n = \frac{1}{n} \sum_{i=1}^{n} X_i \xrightarrow{n \to \infty} E[X]$$

The sample mean converges to the expected value as $n \to \infty$.

### How Long Does It Take for LLN to "Kick In"?

Depends on the system's **variance**. High variance = more trades needed for the edge to manifest.

For a system with win rate $W$ and fixed gain/loss, the probability of being in loss after $n$ trades:

$$P(\text{loss after } n \text{ trades}) \approx \Phi\left(-\frac{E \cdot \sqrt{n}}{\sigma}\right)$$

Where $\Phi$ is the normal CDF and $\sigma$ is the standard deviation per trade.

| Trades | Prob. being in loss (edge 5%, σ=1) | Prob. (edge 10%, σ=1) |
|---|---|---|
| 10 | 44% | 38% |
| 50 | 36% | 24% |
| 100 | 31% | 16% |
| 500 | 13% | 1.3% |
| 1000 | 6% | 0.1% |

**Even with real edge, you can be in loss during the first 100 trades.** This is normal, not a system failure.

---

## 7. EV ≠ Most Likely Outcome

A frequent mistake: confusing expected value with the outcome that will most likely occur.

### Example

You flip 100 coins with q=0.6. EV = 60 heads. But:
- P(exactly 60 heads) ≈ 8%
- P(55-65 heads) ≈ 73%
- P(50-70 heads) ≈ 97%

The EV is the **center of gravity** of the distribution, not the peak. And in asymmetric distributions (like trading returns), the EV can be far from the most frequent outcome.

---

## 8. Compound Edge: When Edge Multiplies

Your ArpaBox system combines multiple filters that are not independent. The compound edge is not the sum of individual edges:

$$\text{Edge}_{\text{total}} \neq \text{Edge}_{\text{MA500}} + \text{Edge}_{\text{box}} + \text{Edge}_{\text{schedule}}$$

Rather, each filter **conditions** the probability:

$$P(\text{win} | \text{MA500} \cap \text{box} \cap \text{schedule} \cap \text{signal})$$

If MA500 filters from 50% to 55%, the box from 55% to 58%, the schedule from 58% to 62%, and the signal from 62% to 65%, the final edge is:

$$\text{Edge} = 0.65 \times R - 0.35$$

Each filter improves the conditional probability, it's not an additive boost.

---

## 9. Edge Decay

All edge degrades over time because:
1. **Others discover the same strategy** → more competition for the same setup
2. **Market conditions change** → what worked in trend doesn't work in range
3. **Market makers adapt** → they modify their algorithms

**Implication**: you must track your edge periodically. If Expectancy drops significantly in the last 100 trades vs the previous 100, investigate.

---

## 10. Reference Formulas

$$\text{Edge} = W \cdot b - (1-W) \quad \text{(for odds } b\text{:1)}$$

$$\text{Expectancy} = W \cdot R - (1-W)$$

$$\text{Kelly } f^* = \frac{\text{Expectancy}}{R} = W - \frac{1-W}{R}$$

$$\text{Profit Factor} = \frac{W \cdot R}{1 - W}$$

$$E[\text{capital after } n \text{ trades}] = C_0 \cdot (1 + f \cdot \text{Expectancy})^n$$
