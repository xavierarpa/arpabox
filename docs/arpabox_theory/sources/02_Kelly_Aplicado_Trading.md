# Kelly Criterion — Applied to Trading

> Extension of classical Kelly to the real world: financial markets, forex, position sizing.
> This document connects Kelly theory with ArpaBox trading operations.

---

## 1. From binary bets to real trades

Classical Kelly assumes two outcomes: win or lose. But a trade has a continuous outcome. There are several ways to adapt Kelly to trading.

### Simplified model: Win/Loss with fixed R:R

If your system has:
- **Win rate** $W$ = probability that the trade is a winner
- **R:R ratio** $R$ = (average gain) / (average loss)

Then the simplified Kelly is:

$$f^* = \frac{W \cdot R - (1 - W)}{R} = \frac{W(R + 1) - 1}{R}$$

Or equivalently:

$$\boxed{f^* = W - \frac{1 - W}{R}}$$

**Interpretation**: the fraction of capital to risk per trade.

#### ArpaBox example

Suppose the system has:
- Win rate $W = 0.55$ (55% winners)
- Average R:R $R = 2.0$ (you win 2x what you lose)

$$f^* = 0.55 - \frac{0.45}{2.0} = 0.55 - 0.225 = 0.325$$

Kelly says to risk **32.5% of capital per trade**. But this is too aggressive in practice. Enter Fractional Kelly.

---

## 2. Fractional Kelly

Full Kelly maximizes growth but at the cost of **enormous drawdowns**. In practice:

$$f_{\text{real}} = k \cdot f^*$$

Where $k$ is a reduction fraction, typically:

| $k$ | Behavior |
|---|---|
| 1.0 | Full Kelly — maximum growth, maximum drawdown |
| 0.5 | Half-Kelly — 75% of growth, greatly reduced drawdown |
| 0.25 | Quarter-Kelly — ~50% of growth, smooth drawdowns |
| 0.1 | Ultra-conservative — slow growth, almost painless |

### Why does Half-Kelly work?

The $G$ (growth rate) vs $f$ curve is **concave and smooth** near the maximum. This means:

- Betting **half** of Kelly costs only **25% of the growth** (not 50%)
- Betting **double** Kelly gives **zero** growth (equivalent to not betting)
- Betting **more than double** Kelly gives **negative** growth (you lose money long-term)

**Golden rule**: It's much worse to overestimate Kelly than to underestimate it.

### ArpaBox with Half-Kelly

With the previous example ($f^* = 0.325$):

$$f_{\text{real}} = 0.5 \times 0.325 = 0.1625 \approx 16\%$$

This is still aggressive. Your **1% of capital** rule equals a fractional Kelly with:

$$k = \frac{0.01}{0.325} = 0.031$$

That's Kelly at **3%**, very conservative. This makes sense if:
1. You're not 100% sure of your statistics ($W$ and $R$ are estimates)
2. The real distribution isn't binary (fat tails, slippage, etc.)
3. You prefer survival over optimization

---

## 3. Kelly with multiple outcomes (continuous result)

For continuous return distributions, the generalized version is:

$$f^* = \frac{\mu - r_f}{\sigma^2}$$

Where:
- $\mu$ = expected return of the trade
- $r_f$ = risk-free rate (in intraday trading, approximately 0)
- $\sigma^2$ = variance of returns

**This is Merton's (1969) version of Kelly for continuous markets.**

### Interpretation for a trading system

If your system produces trades with:
- Average expected return $\mu = 1.2\%$ per trade
- Standard deviation $\sigma = 3\%$

$$f^* = \frac{0.012}{0.03^2} = \frac{0.012}{0.0009} = 13.3$$

This would mean leveraging 13.3x. But you need to adjust for:
- Non-normal distribution (fat tails)
- Transaction costs
- Uncertainty in estimates

---

## 4. The estimation problem

Kelly requires knowing the real probabilities. In a casino, probabilities are exact. In trading, **all are estimates**.

### Impact of estimation error

| If you think your edge is... | But it's actually... | Consequence |
|---|---|---|
| 10% | 10% | Optimal |
| 10% | 5% | You bet double the real Kelly → growth ~0 |
| 10% | 2% | You bet 5x real Kelly → **you lose money** |
| 10% | -1% | You have no edge → certain ruin |

**This is why fractional Kelly is essential in practice.** Not because you're a coward, but because your estimates always have error.

### How many trades do you need to estimate your edge?

To estimate a 55% win rate with a ±5% margin of error (95% confidence interval):

$$n \geq \left(\frac{z_{\alpha/2}}{E}\right)^2 \cdot p(1-p) = \left(\frac{1.96}{0.05}\right)^2 \cdot 0.55 \cdot 0.45 \approx 380 \text{ trades}$$

**You need ~400 trades to be reasonably sure of your win rate.** With fewer, you're guessing.

---

## 5. Kelly for ArpaBox's fragmented strategy

Your system splits entry into 3 levels (0.5, 0.618, 0.764). This changes the Kelly calculation because:

1. **Not all levels activate**: if price only touches 0.5, only 1/3 of the position opens.
2. **The average price varies**: more levels activated = better price but shows more opposing pressure.
3. **Each level has a different activation probability**.

### Fragmented Kelly model

Let:
- $p_1$ = probability that price touches 0.5 and bounces (winning trade level 1)
- $p_2$ = probability it touches 0.618 (levels 1 and 2 activate)
- $p_3$ = probability it touches 0.764 (all 3 levels activate)
- $p_L$ = probability of loss (closes beyond the box extreme)

Risk in each scenario differs, as does the gain. Optimal Kelly is calculated by maximizing:

$$G = p_1 \log(1 + r_1 f) + p_2 \log(1 + r_2 f) + p_3 \log(1 + r_3 f) + p_L \log(1 - f)$$

Where $r_i$ is the return in each scenario. In practice, solved numerically.

---

## 6. Multi-asset Kelly (portfolio Kelly)

If you trade multiple pairs/assets simultaneously, the generalized Kelly for $n$ assets is:

$$\vec{f}^* = \Sigma^{-1} \vec{\mu}$$

Where:
- $\vec{f}^*$ = vector of optimal fractions for each asset
- $\Sigma^{-1}$ = inverse of the return covariance matrix
- $\vec{\mu}$ = vector of expected returns

**Correlated assets reduce the optimal fraction of each.** If you trade EUR/USD and GBP/USD (correlation ~0.85), the combined Kelly is much less than the sum of individual Kellys.

---

## 7. Connection to your 1% rule

Your 1% rule is not arbitrary. It's a conservative Kelly implementation that:

1. **Protects against estimation error** — with fractional Kelly at ~3%
2. **Ensures survival** — you need ~100 consecutive losses to lose everything
3. **Allows recoverable drawdowns** — with 10 consecutive losses you lose ~10%, recoverable with ~11% gain

### When it might make sense to adjust

| Condition | Possible adjustment |
|---|---|
| Verified very high win rate (>65% in 500+ trades) | Increase to 1.5-2% |
| Low or unverified win rate | Maintain or reduce to 0.5% |
| Very high R:R (>3:1) | Consider increasing slightly |
| Correlated trades (same pair, same session) | Reduce to 0.5% per trade |
| Current drawdown >15% | Reduce temporarily |

---

## 8. Quick reference formulas for ArpaBox

### Simplified Kelly (binary)

$$f^* = W - \frac{1-W}{R}$$

### Lot size with fractional Kelly

$$\text{Lot size} = \frac{\text{Capital} \times f_{\text{real}}}{\text{SL (points)} \times \text{Value per point}}$$

Where $f_{\text{real}} = k \cdot f^*$ and $k$ typically between 0.03 and 0.5.

### Expected long-term growth

$$\text{Capital}_n = \text{Capital}_0 \cdot e^{n \cdot G}$$

Where $G$ is the Kelly gain and $n$ the number of trades.

### Trades needed to double capital (at optimal Kelly)

$$n_{\times 2} = \frac{\ln 2}{G}$$

For $G = 0.029$ (60/40 coin): $n_{\times 2} \approx 24$ trades. For a system with $G = 0.005$: $n_{\times 2} \approx 139$ trades.

---

## 9. Summary: what Kelly tells you that common sense doesn't

1. **Size matters as much as direction.** Getting the direction right with wrong size can lose money.
2. **More than double Kelly is worse than not betting.** Overconfidence is lethal.
3. **Same edge, different risk = different bet.** Edge doesn't determine size; edge/odds does.
4. **Variance kills.** Two systems with the same EV but different variance require radically different sizes.
5. **Your estimates have error.** Always use fractional Kelly.
6. **The G curve is asymmetric near the optimum.** Betting half Kelly costs ~25% of growth. Betting double costs 100%. The cost of underestimating is linear; overestimating is quadratic. When in doubt, bet less.
