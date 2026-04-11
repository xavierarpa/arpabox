# Variance, Volatility and Distributions in Trading

> Variance is what separates theory from what happens in your real account.

---

## 1. Variance and Standard Deviation

### Variance of a Trading System

For $n$ trades with returns $r_1, r_2, \ldots, r_n$:

$$\bar{r} = \frac{1}{n} \sum_{i=1}^{n} r_i$$

$$\sigma^2 = \frac{1}{n-1} \sum_{i=1}^{n} (r_i - \bar{r})^2$$

$$\sigma = \sqrt{\sigma^2}$$

Where $\sigma$ is the **standard deviation** = how much returns vary from the mean.

### Why Does It Matter?

Two systems can have the same EV but radically different variance:

| System | EV per trade | σ per trade | Experience |
|---|---|---|---|
| A | +$50 | $80 | Roller coaster, strong streaks, hard to trade |
| B | +$50 | $20 | Smooth curve, high confidence, easy to follow |

Both earn the same in the long run, but System B is **infinitely more tradeable** because:
1. You need fewer trades for the edge to manifest
2. Drawdowns are smaller
3. Optimal Kelly is higher (you can risk more per trade)

---

## 2. Variance in Binary Systems (ArpaBox)

For a system with win rate $W$, fixed gain $G$ and fixed loss $L$:

$$E[r] = W \cdot G - (1-W) \cdot L$$

$$\sigma^2 = W \cdot (G - E[r])^2 + (1-W) \cdot (-L - E[r])^2$$

Simplifying for R:R = $G/L$:

$$\sigma^2 = W(1-W)(G + L)^2$$

**Variance is maximum when $W = 0.5$ and minimum when $W$ is near 0 or 1.** But since we need $W > 0.5$ to have edge, in practice variance is high.

### ArpaBox Example

With $W = 0.55$, $R = 2:1$, risk = $100:

- $G = 200$, $L = 100$, $E[r] = 0.55 \times 200 - 0.45 \times 100 = +65$
- $\sigma^2 = 0.55 \times 0.45 \times (200 + 100)^2 = 0.2475 \times 90000 = 22275$
- $\sigma = 149.25$

**The standard deviation ($149) is more than double the EV ($65).** This is normal. That's why losing streaks are inevitable.

---

## 3. The Variance/Edge² Ratio

A key ratio for evaluating the "tradeability" of a system:

$$\text{Trades for 95\% confidence of being positive} \approx \left(\frac{1.96 \sigma}{E}\right)^2$$

For ArpaBox: $(1.96 \times 149 / 65)^2 \approx (4.49)^2 \approx 20$ trades. With 20 trades, you have ~95% probability of being positive. This is quite good.

If variance were double: you'd need ~80 trades. If 5x: ~500 trades.

---

## 4. Market Volatility

### Historical Volatility

$$\sigma_{\text{hist}} = \sigma(\ln r_t) \cdot \sqrt{T}$$

Where $r_t = P_t / P_{t-1}$ and $T$ = annualization factor (252 for trading days, or the corresponding timeframe).

### ATR (Average True Range)

Practical measure of intraday volatility:

$$\text{TR}_t = \max\left(H_t - L_t,\; |H_t - C_{t-1}|,\; |L_t - C_{t-1}|\right)$$

$$\text{ATR}(n) = \frac{1}{n} \sum_{i=1}^{n} \text{TR}_i$$

**Usage**: ATR tells you the "normal" movement of an asset. If your SL is less than 0.5 ATR, it will be hit by normal noise. If it's greater than 2 ATR, you're leaving money on the table.

**Heuristic rule for SL**:
- Minimum: 0.5 × ATR of entry timeframe
- Ideal: 1.0 – 1.5 × ATR
- Maximum: 2.5 × ATR

> In ArpaBox, the SL is at the box extreme, which naturally tends to be between 1.0-2.0× ATR of the box timeframe. If the SL turns out to be < 0.5 ATR, the box is too small (noise). If > 2.5 ATR, the box is too large (R:R deteriorates).

---

## 5. Relevant Distributions for Trading

### 5.1 Normal Distribution (Gaussian)

$$f(x) = \frac{1}{\sigma\sqrt{2\pi}} e^{-\frac{(x-\mu)^2}{2\sigma^2}}$$

**Properties**:
- 68% of data within ±1σ
- 95% within ±2σ
- 99.7% within ±3σ

**Problem**: market returns are **NOT** normal. They have fat tails.

### 5.2 Log-Normal Distribution

If $\ln X \sim \mathcal{N}(\mu, \sigma^2)$, then $X$ is log-normal.

Asset prices are frequently modeled as log-normal (Black-Scholes model). This implies that **logarithmic returns** are normal.

### 5.3 Fat Tails (Heavy-tailed Distributions)

In reality, markets exhibit:
- **Leptokurtosis**: more extreme events than the normal predicts
- **Skewness**: asymmetry in the distribution

Events the normal distribution says are "impossible":

| Event | Normal prob. | Real frequency |
|---|---|---|
| 3σ movement | 1 in 370 | ~1 in 50 |
| 4σ movement | 1 in 31,574 | ~1 in 500 |
| 5σ movement | 1 in 3.4M | ~1 in 5,000 |
| 10σ movement | 1 in 10^23 | Has happened several times |

**Black Monday (1987)**: 22% drop in one day = ~25σ movement. Normal probability: 10^{-135}. But it happened.

### 5.4 Pareto Distribution / Power Law

Many market phenomena follow power laws:

$$P(X > x) \sim x^{-\alpha}$$

Where $\alpha$ (tail index) determines how "heavy" the tails are:
- $\alpha > 3$: finite variance, behaves almost like normal
- $2 < \alpha < 3$: finite variance but slow convergence
- $\alpha < 2$: infinite variance, sample mean doesn't converge

Financial markets typically have $\alpha \approx 3$, which is right at the edge.

---

## 6. Implications for ArpaBox

### 6.1 Your SL Protects You from Fat Tails

By having a fixed SL at the box extreme, **you truncate the loss distribution**. It doesn't matter if there's a 10σ movement: your maximum loss is the SL (+ slippage).

But slippage during extreme events can be significant:
- Gaps: price can open beyond your SL
- Liquidity: during flash crashes, there's no counterparty

**That's why 1% risk is conservative**: even with 50% slippage on your SL, the real loss would be 1.5%.

### 6.2 Your Gains Can Benefit from Fat Tails

If you let winners run (pro-trend option), you capture positive tail movements. This creates an asymmetric distribution in your favor:
- Losses: truncated by SL → left tail cut
- Gains: free → right tail intact

**This artificially created asymmetry is the foundation of a good trading system.**

---

## 7. Coefficient of Variation (CV)

$$\text{CV} = \frac{\sigma}{|\mu|}$$

Measures how much variance you have per unit of return. It's like a simplified "Sharpe Ratio".

| CV | Interpretation |
|---|---|
| < 1 | Strong signal, low variance relative to return |
| 1 – 3 | Normal for trading |
| > 3 | Too much variance for the return you generate |
| > 5 | You're basically playing the lottery |

---

## 8. Return Autocorrelation

Are your trade returns independent? If not, the variance formulas change.

**Positive autocorrelation** (winning streak → more winners): the real variance is **greater** than calculated assuming independence.

**Negative autocorrelation** (winner → loser): the real variance is **smaller**.

To verify:

$$\rho_k = \frac{\sum_{i=1}^{n-k}(r_i - \bar{r})(r_{i+k} - \bar{r})}{\sum_{i=1}^{n}(r_i - \bar{r})^2}$$

If $|\rho_1| > 2/\sqrt{n}$, the autocorrelation is significant. If present, you must adjust:
- Kelly (reduce it if positive autocorrelation)
- Drawdown estimates (they will be worse than calculated)
- Your psychology (streaks will be longer than "normal")
