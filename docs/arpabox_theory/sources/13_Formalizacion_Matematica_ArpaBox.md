# ArpaBox — Mathematical Formalization of the System

> Everything the system does, expressed in the language of probability and information theory.

---

## 1. Formal System Definition

Let:
- $P_t$ = asset price at time $t$
- $\text{MA}_{500}(t) = \frac{1}{500}\sum_{i=0}^{499} P_{t-i}$ = 500-period moving average
- $\text{Box}(H, L)$ = box with ceiling $H$ and floor $L$
- $M = (H + L)/2$ = midpoint (50%)
- $F_{618} = H - 0.618(H - L)$ for BUY, $L + 0.618(H - L)$ for SELL
- $F_{764} = H - 0.764(H - L)$ for BUY, $L + 0.764(H - L)$ for SELL

### Entry Condition (Signal A, BUY)

$$\text{Enter} \iff \begin{cases} P_t > \text{MA}_{500}(t) & \text{(trend)} \\ P_t \in [F_{764}, M] & \text{(retracement zone)} \\ R(P_t) = 1 & \text{(rejection signal)} \\ t \in \mathcal{T}_{\text{liquid}} & \text{(valid session)} \end{cases}$$

Where $R(P_t)$ is a binary rejection indicator (pin bar, engulfing, etc.) and $\mathcal{T}_{\text{liquid}}$ = {09:00-10:00 London, 15:30-16:30 NY}.

---

## 2. Conditional Trade Probability

Using Bayesian notation, the probability of a winning trade:

$$P(\text{win}) = P(\text{win} | \text{all filters})$$

Decomposing by chain rule:

$$P(\text{win} | T, B, H, S) = \frac{P(S | \text{win}, T, B, H) \cdot P(\text{win} | T, B, H)}{P(S | T, B, H)}$$

Where $T$ = trend, $B$ = box, $H$ = session, $S$ = rejection signal.

In practice, we estimate $P(\text{win} | T, B, H, S) = W$ directly from historical data.

---

## 3. Per-Trade Result Distribution

Simplified model with 3 fragmented entry scenarios:

| Scenario | Prob. | Active entries | Result |
|---|---|---|---|
| Bounce at 50% | $p_1$ | Level 1 only | +$R_1 \cdot f/3$ |
| Touches 618, bounces | $p_2$ | Levels 1 and 2 | +$R_2 \cdot 2f/3$ |
| Touches 764, bounces | $p_3$ | All 3 levels | +$R_3 \cdot f$ |
| Loss (SL) | $p_L$ | Those that opened | $-f \cdot k/3$ (where $k$ = active levels) |

With the constraint: $p_1 + p_2 + p_3 + p_L = 1$.

### System Expected Value

$$E = \sum_{i=1}^{3} p_i \cdot G_i - p_L \cdot L_{\text{avg}}$$

Where $G_i$ = gain in scenario $i$, $L_{\text{avg}}$ = weighted average loss.

---

## 4. Optimal Kelly for the Fragmented System

The Kelly gain for the complete system:

$$G(f) = \sum_{i=1}^{3} p_i \ln(1 + R_i f_i) + p_L \ln(1 - f_L)$$

Where $f_i$ and $f_L$ depend on how many levels are activated and the allocation to each.

For equal allocation (1/3 per level), with total risk $f$:

$$G(f) = p_1 \ln\left(1 + R_1 \frac{f}{3}\right) + p_2 \ln\left(1 + R_2 \frac{2f}{3}\right) + p_3 \ln(1 + R_3 f) + p_L \ln(1 - f)$$

Maximized numerically: $f^* = \arg\max_f G(f)$.

---

## 5. Information Extracted Per Trade

### Result Entropy Without Information

$$H_0 = -0.5 \log_2 0.5 - 0.5 \log_2 0.5 = 1 \text{ bit}$$

### Result Entropy With the System

$$H_1 = -W \log_2 W - (1-W) \log_2(1-W)$$

### Mutual Information: What the System Knows

$$I = H_0 - H_1 = 1 + W \log_2 W + (1-W) \log_2(1-W)$$

### Maximum Gain (Kelly-Shannon)

$$G_{\max} = I$$

| $W$ | $I$ (bits) | $G_{\max}$ |
|---|---|---|
| 0.52 | 0.0011 | 0.11% |
| 0.55 | 0.0072 | 0.72% |
| 0.58 | 0.0185 | 1.85% |
| 0.60 | 0.0290 | 2.90% |
| 0.65 | 0.0659 | 6.59% |

*Note: these values are for even bets (1:1). For R:R > 1:1, the gain is higher because the effective edge increases. With R:R 2:1, a 55% win rate produces edge = 0.65 (not 0.10), which implies $G_{\max}$ substantially higher than the table.*

### Variance Drag

Real geometric growth is always less than expected arithmetic:

$$G \approx E[r] - \frac{\sigma^2}{2}$$

With your 1% risk ($f = 0.01$), variance is so low that drag is negligible (~0.005%). With full Kelly ($f = 0.325$), drag devours a significant portion of the return. **This is the deep mathematical reason why your 1% rule works: it minimizes variance drag.**

---

## 6. Formal Performance Metrics

### System Sharpe Ratio

$$S = \frac{E[r]}{\sigma_r} \cdot \sqrt{N_{\text{trades/year}}}$$

Where $r$ = return per trade.

### Sortino Ratio

$$\text{So} = \frac{E[r]}{\sigma_{\text{down}}} \cdot \sqrt{N}$$

Where $\sigma_{\text{down}}$ only includes negative returns.

### CAGR (Compound Annual Growth Rate)

$$\text{CAGR} = \left(\frac{V_{\text{final}}}{V_0}\right)^{1/T} - 1$$

### MAR Ratio (CAGR / Max Drawdown)

$$\text{MAR} = \frac{\text{CAGR}}{\text{MDD}}$$

---

## 7. Equity Curve Model

With fixed fraction $f$ and independent trades:

$$V_n = V_0 \prod_{i=1}^{n} (1 + r_i)$$

Where $r_i = f \cdot R$ if trade $i$ is a winner, $r_i = -f$ if a loser.

The logarithm of capital:

$$\ln V_n = \ln V_0 + \sum_{i=1}^{n} \ln(1 + r_i)$$

By the CLT, for large $n$:

$$\ln V_n \sim \mathcal{N}\left(\ln V_0 + n \cdot E[\ln(1+r)],\; n \cdot \text{Var}[\ln(1+r)]\right)$$

That is, **capital follows a log-normal distribution**, and the **log of capital follows a normal**.

### Mean Growth (Drift)

$$\mu_{\ln} = E[\ln(1+r)] = W \ln(1 + fR) + (1-W) \ln(1 - f)$$

### Equity Volatility

$$\sigma_{\ln} = \sqrt{W \ln^2(1+fR) + (1-W)\ln^2(1-f) - \mu_{\ln}^2}$$

### Probability of Reaching a Target

To reach a multiple $M$ of capital (e.g.: $M = 2$ to double):

$$P(V_n \geq M \cdot V_0) = \Phi\left(\frac{n \cdot \mu_{\ln} - \ln M}{\sigma_{\ln}\sqrt{n}}\right)$$

---

## 8. The Fundamental Inequality of Your System

**Your system is profitable if and only if:**

$$W \cdot R > 1 - W$$

$$\iff W > \frac{1}{1 + R}$$

For R:R = 2:1: $W > 1/3 = 33.3\%$. Any win rate above 33% with R:R 2:1 produces positive edge.

Your estimate of $W \approx 55\%$ is **well above** breakeven. The excess is the edge:

$$\text{Edge} = W - \frac{1}{1+R} = 0.55 - 0.333 = 0.217$$

**21.7 percentage points of margin** before reaching breakeven. This gives you enormous margin for error in your estimate.

---

## 9. Positive Geometric Growth Condition

Capital grows if and only if:

$$\mu_{\ln} > 0$$

$$W \ln(1 + fR) + (1-W) \ln(1-f) > 0$$

For $f = 0.01$, $R = 2$, $W = 0.55$:

$$0.55 \ln(1.02) + 0.45 \ln(0.99) = 0.55 \times 0.0198 + 0.45 \times (-0.01005)$$
$$= 0.01089 - 0.00452 = 0.00637 > 0 \quad \checkmark$$

**Growth guaranteed** (statistically) with these parameters.

### When does growth stop?

$$W_{\text{min}}(f, R) = \frac{-\ln(1-f)}{\ln(1+fR) - \ln(1-f)}$$

For $f = 0.01$, $R = 2$:

$$W_{\text{min}} = \frac{0.01005}{0.0198 + 0.01005} = \frac{0.01005}{0.02985} = 0.337$$

**You need win rate > 33.7% to grow with these parameters.** You have enormous margin.

---

## 10. Symbol Glossary

| Symbol | Meaning |
|---|---|
| $W$ | Win rate (probability of winning trade) |
| $R$ | Reward-to-Risk ratio |
| $f$ | Fraction of capital risked per trade |
| $f^*$ | Optimal Kelly fraction |
| $G$ | Kelly gain (growth rate per trade) |
| $E$ | Edge (expected gain per unit risked) |
| $\sigma$ | Standard deviation |
| $H$ | Entropy |
| $I$ | Mutual information |
| $V_n$ | Capital after $n$ trades |
| MDD | Maximum Drawdown |
| MAE | Maximum Adverse Excursion |
| MFE | Maximum Favorable Excursion |
