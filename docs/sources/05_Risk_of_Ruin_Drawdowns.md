# Risk of Ruin and Drawdowns

> Mathematics of survival: how much you can lose before your system (or your psychology) breaks.

---

## 1. Risk of Ruin

The **risk of ruin** is the probability that your capital reaches $0$ (or an unacceptable level) before reaching a goal.

### Classic Ruin Formula (Fixed Bet, Binary Game)

For a game with probability of winning $q$, losing $p = 1 - q$, fixed gain/loss of $1$ unit, starting with $n$ units:

$$P(\text{ruin}) = \begin{cases} \left(\frac{p}{q}\right)^n & \text{if } q > p \\ 1 & \text{if } q \leq p \end{cases}$$

| Capital (units) | $q = 0.51$ | $q = 0.55$ | $q = 0.60$ |
|---|---|---|---|
| 10 | 67% | 15% | 1.7% |
| 20 | 45% | 2.4% | 0.03% |
| 50 | 14% | 0.01% | ~0% |
| 100 | 1.9% | ~0% | ~0% |

**Insight**: With 10% edge ($q = 0.55$), 20 units of capital are enough for ruin to be ~2.4%. With 2% edge ($q = 0.51$), you need 100 units.

### For Fixed Fraction of Capital (Kelly-like)

When you risk a fixed percentage $f$ of capital (like ArpaBox with 1%), you never reach exactly $0$ — capital becomes asymptotically small. Ruin is redefined as falling below a threshold (e.g.: 50% of initial capital).

For fixed fraction:

$$P(\text{drawdown} \geq D) \approx \left(\frac{1 - f^*}{1 - f}\right)^{D/f}$$

Where $f^*$ is the optimal Kelly and $f$ is the fraction you actually use.

---

## 2. Expected Maximum Drawdown

### What Is a Drawdown?

$$\text{Drawdown}(t) = \frac{\text{Peak}(t) - \text{Capital}(t)}{\text{Peak}(t)}$$

It's the percentage drop from the all-time high of capital. The **Maximum Drawdown (MDD)** is the worst drawdown observed.

### Expected Drawdown by Kelly Fraction

| Fraction used ($f/f^*$) | Expected max drawdown | Prob. of DD > 50% |
|---|---|---|
| 2.0 (double Kelly) | ~100% | ~100% |
| 1.0 (full Kelly) | ~50-80% | significant |
| 0.5 (half-Kelly) | ~25-40% | low |
| 0.25 (quarter-Kelly) | ~10-20% | very low |
| ~0.03 (ArpaBox 1% rule) | ~5-10% | negligible |

### Approximate MDD Formula

For a system with $n$ trades, fraction $f$, win rate $W$:

$$E[\text{MDD}] \approx f \cdot \sqrt{2n \cdot W(1-W)} \cdot \frac{1}{\text{Expectancy}}$$

There is no exact closed-form formula; it's better estimated with Monte Carlo simulation (see document 09).

---

## 3. Losing Streaks

The probability of having $k$ consecutive losses in $n$ trades with loss rate $L = 1 - W$:

### Exact Probability of a Streak of $k$

$$P(\text{at least } k \text{ in a row}) \approx 1 - (1 - L^k)^{n - k + 1}$$

For win rate 55% ($L = 0.45$):

| Streak | Prob. in 100 trades | Prob. in 500 trades | Prob. in 1000 trades |
|---|---|---|---|
| 3 in a row | 99% | ~100% | ~100% |
| 5 in a row | 64% | 99% | ~100% |
| 7 in a row | 10% | 41% | 66% |
| 10 in a row | 0.4% | 2% | 4% |

**Conclusion**: with 500 trades, you need to survive streaks of 5-7 consecutive losses. This is **normal**, not a failure.

### Impact on Capital (1% risk)

| Losing streak | Remaining capital |
|---|---|
| 5 trades | $0.99^5 = 95.1\%$ |
| 7 trades | $0.99^7 = 93.2\%$ |
| 10 trades | $0.99^{10} = 90.4\%$ |
| 20 trades | $0.99^{20} = 81.8\%$ |

**Your 1% rule means even 20 consecutive losses only cost ~18% of capital.** This is recoverable.

---

## 4. Drawdown Recovery

After a drawdown of $D\%$, you need a gain of:

$$\text{Required gain} = \frac{D}{1 - D}$$

This formula is derived from solving $(1-D)(1+g) = 1$, i.e., $g = D/(1-D)$. It's a hyperbola: the marginal cost of each additional drawdown point **accelerates**.

| Drawdown | Gain to recover | Marginal cost (per +10% DD) |
|---|---|---|
| 5% | 5.3% | — |
| 10% | 11.1% | +5.8pp |
| 20% | 25.0% | +13.9pp |
| 30% | 42.9% | +17.9pp |
| 50% | 100% | +57.1pp |
| 70% | 233% | +133pp |
| 90% | 900% | +667pp |

**Recovery is non-linear.** A 50% drawdown requires doubling capital. A 90% drawdown requires 10x. That's why drawdown prevention is exponentially more important than recovery.

### Recovery Time

With Expectancy $E$ and risk per trade $f$, the expected number of trades to recover from a drawdown of $D$:

$$n_{\text{recovery}} \approx \frac{-\ln(1 - D)}{f \cdot E}$$

For $D = 10\%$, $f = 1\%$, $E = 0.35$:

$$n \approx \frac{0.105}{0.0035} = 30 \text{ trades}$$

---

## 5. Psychological vs. Mathematical Drawdown

Mathematical drawdown is a number. Psychological drawdown is a spiral:

| Drawdown | Typical reaction | Real risk |
|---|---|---|
| 0-5% | "Normal, I follow the plan" | Low |
| 5-10% | "Hmm, let me review recent trades" | Low |
| 10-15% | "Did something change?" Doubt begins | Medium |
| 15-25% | "The system doesn't work" — overcompensation | High |
| 25-50% | Revenge trading, system abandonment, or paralysis | Very high |
| >50% | Psychological ruin before financial ruin | Catastrophic |

**The greatest threat of drawdown is not the loss of capital. It's the loss of discipline that causes further capital loss.**

---

## 6. Maximum Adverse Excursion (MAE)

The **MAE** of a trade is how much the price moved against you before (if it did) returning to profitability.

What is it for?
1. **Validate SL placement**: if 90% of your winning trades have MAE < 20 pips but your SL is at 40 pips, your SL is too wide
2. **Detect premature entries**: if the average MAE is high, you're entering too early
3. **Optimize the SL**: the optimal SL is just above the 90th percentile MAE of winning trades

### Typical MAE/MFE Distribution

For a good system:
- MAE of winners: concentrated near 0 (price doesn't go far against you before winning)
- MFE (Maximum Favorable Excursion) of losers: concentrated near 0 (losers were never very favorable)

**A healthy system shows clear separation between the MAE distributions of winners and losers.**

---

## 7. Calmar Ratio and Other Risk-Adjusted Metrics

### Calmar Ratio

$$\text{Calmar} = \frac{\text{Annualized return}}{\text{Maximum Drawdown}}$$

| Calmar | Interpretation |
|---|---|
| < 1.0 | Bad: the drawdown was greater than annual return |
| 1.0 – 2.0 | Decent |
| 2.0 – 5.0 | Good |
| > 5.0 | Excellent (or small sample size) |

### Sharpe Ratio

$$\text{Sharpe} = \frac{E[R] - r_f}{\sigma_R}$$

Where $E[R]$ = expected return, $r_f$ = risk-free rate, $\sigma_R$ = standard deviation of return.

### Sortino Ratio (better for trading)

$$\text{Sortino} = \frac{E[R] - r_f}{\sigma_{\text{downside}}}$$

Only penalizes downside volatility. A system with highly variable gains but controlled losses has a better Sortino than Sharpe.

---

## 8. Practical Survival Rule

To survive long-term, your system needs:

$$\frac{\text{Capital in risk units}}{\text{Expected maximum losing streak}} > 3$$

Where "risk units" = capital / risk per trade.

With 1% risk: 100 units. Expected maximum streak in 500 trades with W=55%: ~7. Ratio: $100/7 \approx 14$. **You have plenty of margin.**

If the ratio falls below 3, reduce risk per trade.

---

## 9. Connection with Kelly

Kelly and risk of ruin are directly connected:

- **Full Kelly** → drawdowns of 50-80% are likely → psychological ruin almost certain
- **Half-Kelly** → drawdowns of 25-40% → difficult but survivable
- **Your 1% rule** (~3% Kelly) → drawdowns of 5-10% → completely manageable

The Kelly fraction you use directly determines your drawdown profile. **Choosing the right fraction is both a mathematical and psychological decision.**
