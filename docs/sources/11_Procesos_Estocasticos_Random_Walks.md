# Stochastic Processes and Random Walks in Markets

> The market as a probabilistic machine: what models exist, when they apply, and where they fail.

---

## 1. Random Walk

A **random walk** is a process where each step is random and independent of the previous one.

### Arithmetic Random Walk

$$P_{t+1} = P_t + \epsilon_t, \quad \epsilon_t \sim \mathcal{N}(0, \sigma^2)$$

**Problem**: allows negative prices.

### Geometric Random Walk (GBM)

$$\frac{dP}{P} = \mu \, dt + \sigma \, dW_t$$

Or in discrete form:

$$P_{t+1} = P_t \cdot e^{(\mu - \sigma^2/2)\Delta t + \sigma\sqrt{\Delta t} \cdot Z_t}$$

Where $Z_t \sim \mathcal{N}(0, 1)$.

**This is the standard model** (Black-Scholes). It implies:
- **Log returns** are normal
- Prices are always positive
- Volatility is constant

### Efficient Market Hypothesis (EMH)

If the market is efficient, prices follow a random walk and **no edge is possible** because all information is already incorporated into the price.

**Reality**: the EMH is approximately correct for very liquid markets and long horizons. But there are systematic deviations:
- **Momentum**: assets that went up tend to keep going up (over horizons of weeks to months)
- **Mean reversion**: at short horizons (intraday), there is some reversion
- **Microstructure**: liquidity, spread, and order flow create exploitable patterns

**Your ArpaBox system operates precisely in the EMH's cracks**: zones where microstructure (boxes, liquidity at the 50%) creates temporary inefficiencies.

---

## 2. Martingales

A process $X_t$ is a **martingale** if:

$$E[X_{t+1} | X_1, \ldots, X_t] = X_t$$

**Interpretation**: the best prediction of the next value is the current value. No trend.

### Is the market a martingale?

- **Prices**: approximately yes, in the short term
- **Risk-adjusted prices**: theoretically yes (this is the basis of derivatives pricing)
- **Your equity curve**: should NOT be a martingale — if your system has edge, your capital should have a positive trend

### Importance for sizing

If your equity curve is a martingale ($E[\text{next capital}] = \text{current capital}$), your system has NO edge, and any sizing (including Kelly) is irrelevant: the long-term result is zero.

---

## 3. Markov Processes

A process is **Markovian** if the future only depends on the present, not the past:

$$P(X_{t+1} | X_t, X_{t-1}, \ldots, X_1) = P(X_{t+1} | X_t)$$

### Is the market Markovian?

Partially. If it were perfectly Markovian, classical technical analysis (candlestick patterns, etc.) wouldn't work, because the past would be irrelevant.

But there is evidence of non-Markovian effects:
- **Volatility clustering**: high volatility periods tend to follow other high volatility periods (GARCH model)
- **Volatility autocorrelation**: volatility has long memory
- **Return autocorrelation**: weak but sometimes present

**Your box is a non-Markovian concept**: it uses past information (box extremes, MA500) to condition the current decision.

---

## 4. Brownian Motion

Brownian motion $W_t$ is the fundamental continuous random walk:

Properties:
1. $W_0 = 0$
2. Increments $W_{t+s} - W_t$ are independent of $\{W_u : u \leq t\}$
3. $W_{t+s} - W_t \sim \mathcal{N}(0, s)$
4. Paths are continuous (but not differentiable at any point)

### Brownian Scaling

$$\text{Var}(W_t - W_s) = |t - s|$$

Standard deviation scales with $\sqrt{t}$, not $t$. This has enormous implications:

- If daily volatility is 1%, **monthly** volatility (~20 days) is $1\% \times \sqrt{20} \approx 4.5\%$, NOT $20\%$
- If the 15-minute ATR is 10 pips, the daily ATR is NOT $10 \times 96 = 960$ pips but $10 \times \sqrt{96} \approx 98$ pips

**Fundamental rule**: volatility scales with $\sqrt{T}$ for uncorrelated processes. If it scales faster, there's momentum. If it scales slower, there's mean reversion.

---

## 5. Volatility Clustering (GARCH)

Market volatility is NOT constant. It comes in clusters:

$$\sigma_t^2 = \omega + \alpha \epsilon_{t-1}^2 + \beta \sigma_{t-1}^2$$

Where:
- $\omega$ = base volatility
- $\alpha$ = how quickly it reacts to recent shocks
- $\beta$ = volatility persistence

**Typical values**: $\alpha \approx 0.05-0.15$, $\beta \approx 0.80-0.95$, $\alpha + \beta \approx 0.95-0.99$.

### Implications for ArpaBox

1. **After a large move, expect more large moves**: boxes formed after high volatility will tend to have more volatility. Adjust SL expectations.

2. **After calm, expect calm**: boxes in low volatility periods will be narrower. SL will be tighter and R:R potentially better.

3. **Box breakouts during high volatility are more violent**: use wider slippage in your calculation.

---

## 6. Mean Reversion vs. Momentum

### Mean Reversion

Price tends to return to a "fair" level:

$$P_{t+1} - P_t = \theta(\mu - P_t) + \sigma \epsilon_t$$

Where $\theta$ = reversion speed, $\mu$ = mean.

**Your system exploits mean reversion within the box**: the retracement to 50% is literally reversion to the box mean.

### Momentum

Price tends to continue in the same direction:

$$P_{t+1} - P_t = \alpha(P_t - P_{t-1}) + \sigma \epsilon_t$$

**Your system also exploits momentum**: the condition to trade in the direction of MA500 is betting on macro momentum continuation.

### The Duality

ArpaBox combines both:
- **Momentum at macro level** (MA500 → the trend continues)
- **Mean reversion at micro level** (50% of the box → the retracement is temporary)

This combination is more robust than betting on just one of the two. In formal terms, the system exploits the **multiscale decomposition** of price: the low-frequency signal (trend) maintains while the high-frequency signal (retracement) oscillates around known equilibrium points (the 50% of the box). It's the same idea behind Fourier filters or wavelets: separating components by temporal scale.

---

## 7. Fat Tails and Mandelbrot's Model

Benoît Mandelbrot observed that market returns have a **Lévy-stable** distribution with heavier tails than the normal.

### Finite vs. Infinite Moments

| Distribution | Variance | Kurtosis | Use |
|---|---|---|---|
| Normal | Finite | 3 (mesokurtic) | Classical model |
| t-Student (ν > 2) | Finite | > 3 | Better for markets |
| Lévy-stable (α < 2) | Infinite | Doesn't exist | Mandelbrot |
| Normal inverse Gaussian | Finite | > 3 | Financial fitting |

### Tail Exponent

For market returns, the tail exponent $\alpha$ is usually between 2 and 5:

$$P(|r| > x) \sim x^{-\alpha}$$

With $\alpha \approx 3$ for many markets. This implies:
- Variance exists (requires $\alpha > 2$) but converges slowly
- Kurtosis may not exist (requires $\alpha > 4$)
- Extreme events are **much** more frequent than predicted by the normal

---

## 8. First Passage Time

How long does it take for the price to reach a given level?

For a Brownian motion with drift $\mu$ and volatility $\sigma$, the expected first passage time to level $a$ is:

$$E[T_a] = \frac{a}{\mu} \quad \text{(if } \mu > 0 \text{ and } a > 0\text{)}$$

And the time distribution is:

$$f_{T_a}(t) = \frac{|a|}{\sigma\sqrt{2\pi t^3}} \exp\left(-\frac{(a - \mu t)^2}{2\sigma^2 t}\right)$$

### Application: time to reach SL or TP

If your TP is at $a$ pips and your SL at $-b$ pips, with drift $\mu$ and volatility $\sigma$:

$$P(\text{TP before SL}) = \frac{1 - e^{-2\mu b/\sigma^2}}{e^{2\mu a/\sigma^2} - e^{-2\mu b/\sigma^2}}$$

For $\mu = 0$ (no drift):

$$P(\text{TP first}) = \frac{b}{a + b}$$

**If R:R = 2:1 ($a = 2b$) and no drift**: $P(\text{TP}) = 1/3$. You need edge (drift) for a high R:R to work.

---

## 9. Implications for System Evaluation

| Market Property | Impact on ArpaBox | Action |
|---|---|---|
| Volatility clustering | SL can be swept in clusters | Consider variable ATR |
| Fat tails | Slippage on extreme events | Keep risk low (1%) |
| Intraday mean reversion | The 50% of the box works | It's the system's basis |
| Macro momentum | MA500 captures trend | It's the directional filter's basis |
| √t scaling | Going from 15M to 4H multiplies volatility by ~4, not 16 | Adjust expectations between timeframes |
