# Information Theory and Trading

> The deep connection between Shannon, Kelly, and the quality of your trading signals.

---

## 1. Shannon Information

Claude Shannon (1948) defined **information** as reduction of uncertainty. The unit is the **bit**.

### Entropy

The **entropy** of a random variable $X$ with possible values $x_1, \ldots, x_n$ is:

$$H(X) = -\sum_{i=1}^{n} p_i \log_2 p_i$$

It's the **average uncertainty** before observing $X$.

| Scenario | Entropy | Meaning |
|---|---|---|
| Fair coin ($q = 0.5$) | 1 bit | Maximum uncertainty |
| Biased coin ($q = 0.6$) | 0.971 bits | Some information |
| Biased coin ($q = 0.9$) | 0.469 bits | High predictability |
| Deterministic coin ($q = 1$) | 0 bits | No uncertainty |

### Market Entropy

The market at a given point has an entropy. If the probability of up/down is 50/50, entropy is maximum (1 bit) and **there is no exploitable information**. Each filter you apply (MA500, box, schedule) **reduces the entropy** of the outcome, i.e., makes the result more predictable.

---

## 2. Mutual Information

The **mutual information** between two variables $X$ (what you can observe) and $Y$ (the trade outcome) measures how much useful information $X$ gives you about $Y$:

$$I(X;Y) = H(Y) - H(Y|X)$$

- $H(Y)$ = total uncertainty about the outcome
- $H(Y|X)$ = residual uncertainty after observing your signal
- $I(X;Y)$ = uncertainty reduction = **useful information**

### Example: MA500 as an Information Channel

Without MA500: P(winning trade) = 50%. $H(Y) = 1$ bit.
With MA500: P(winner | in favor of MA500) = 55%. $H(Y|X) = 0.993$ bits.

$$I(\text{MA500}; Y) = 1 - 0.993 = 0.007 \text{ bits}$$

Seems little, but that 0.007 bits is enough to make money with Kelly.

---

## 3. Kelly's Deep Result: $G_{\max} = R$

Kelly proved that the maximum capital growth rate is exactly equal to the channel transmission rate:

$$\boxed{G_{\max} = R = 1 + p \log_2 p + q \log_2 q}$$

For a binary symmetric channel with error rate $p$:
- $R$ = channel transmission rate
- $G_{\max}$ = growth rate per bet

**This connects two seemingly separate ideas**:
1. Shannon: how much information can pass through a noisy cable?
2. Kelly: how much money can I make with an imperfect signal?

**The answer is the same.** Your maximum gain is limited by the **quality of your information**.

### The Conspirator Analogy

Imagine you bet on a coin and an accomplice tells you the result before betting, but the communication channel has noise (error probability $p$):

| Channel quality | $p$ | $R$ (bits) | $G_{\max}$ | Interpretation |
|---|---|---|---|---|
| Perfect | 0 | 1.000 | 100% | Double every round |
| Very good | 0.05 | 0.714 | 71.4% | |
| Good | 0.10 | 0.531 | 53.1% | |
| Mediocre | 0.20 | 0.278 | 27.8% | |
| Marginal | 0.40 | 0.029 | 2.9% | 60/40 coin |
| Useless | 0.50 | 0 | 0% | No information |

---

## 4. Signal vs. Noise in Trading

### Signal-to-Noise Ratio (SNR)

$$\text{SNR} = \frac{\text{Signal}}{\text{Noise}} = \frac{|\mu|}{\sigma}$$

Where $\mu$ = expected return per trade, $\sigma$ = standard deviation.

In trading, the SNR is usually low (0.05 – 0.5). **The market is more noise than signal.** Your system must:
1. **Maximize signal**: choose setups with maximum edge
2. **Minimize noise**: filter noisy timeframes (not 1M), trade during liquidity hours
3. **Integrate over time**: many trades so the signal emerges from noise (LLN)

### Bits of Information per Trade

If your system wins 55% of the time in a binary game, the information you extract from the market per trade is:

$$I = 1 + 0.45 \log_2 0.45 + 0.55 \log_2 0.55 = 0.007 \text{ bits}$$

You need many trades to accumulate enough bits. In ~100 trades, you accumulate ~0.7 bits, which is enough to grow considerably.

---

## 5. Channel Capacity and System Limits

### Channel Capacity

The capacity of a binary symmetric channel is:

$$C = 1 + p \log_2 p + (1-p) \log_2(1-p)$$

**You can't extract more information from the market than the market contains.** If the true probability in your setup is 55%, the capacity is ~0.007 bits/trade. No matter how many additional indicators you add; if they don't contribute new information about the outcome, they don't improve $G_{\max}$.

### Redundant vs. Complementary Indicators

If you add an indicator that is 100% correlated with MA500, it adds no information. If you add an indicator that contributes **independent** information, the total capacity increases.

**Key question**: when you add a filter, does it improve your win rate? If not, it's redundant. If yes, it's contributing new information.

---

## 6. Conditional Entropy and ArpaBox Filters

Your filter chain successively reduces entropy:

```
H(outcome)                           = 1.000 bits  (50/50, no info)
H(outcome | MA500 trend)             = 0.993 bits  (~55/45)
H(outcome | MA500 + box)             = 0.975 bits  (~58/42)
H(outcome | MA500 + box + schedule)  = 0.954 bits  (~61/39)
H(outcome | all + rejection signal)  = 0.934 bits  (~64/36)
```

Each filter reduces entropy a little. Total information extracted:

$$I_{\text{total}} = 1.000 - 0.934 = 0.066 \text{ bits}$$

And therefore: $G_{\max} = 0.066$ → growth of ~6.6% per trade at Kelly optimum.

*(Note: these numbers are illustrative. Real values depend on your statistics.)*

---

## 7. Redundancy and Robustness

There's a trade-off in filters:
- **More filters** → less entropy → more information → higher $G_{\max}$
- **More filters** → fewer opportunities → fewer trades per day

Total throughput is:

$$\text{Throughput} = G_{\max} \times \text{trades per unit of time}$$

A system with $G = 0.03$ and 5 trades/day can be better than one with $G = 0.06$ and 1 trade/day:

$$0.03 \times 5 = 0.15 > 0.06 \times 1 = 0.06$$

**What matters is not just the quality of information, but the frequency at which you can exploit it.**

---

## 8. Data Compression and Pattern Recognition

Shannon also proved that data can be compressed down to its entropy but no further. This has a trading analog:

- **Real patterns** (boxes, trends, support levels) = compressible information = there is structure
- **Noise** (random movements) = incompressible = there is no structure

If you can describe price action compactly ("bullish trend with retracement to 50% of the box"), there is exploitable information. If you need to describe every tick, it's pure noise.

**Your ArpaBox system is fundamentally a compressor**: it reduces all price action to a binary signal (enter or don't enter) based on structural patterns.

---

## 9. Market Entropy Rate

The **entropy rate** measures the rate at which the market generates new information:

$$h = \lim_{n \to \infty} \frac{1}{n} H(X_1, X_2, \ldots, X_n)$$

If the market were a perfect random walk, $h$ would be maximum. The difference between $h$ and the theoretical maximum is the **residual predictability** of the market.

Empirical studies suggest this difference is small but non-zero, which justifies that trading systems can work, but that their edges are modest.

---

## 10. Practical Summary

| Concept | Application |
|---|---|
| Entropy | How much uncertainty there is in your trade outcome |
| Mutual information | How much uncertainty your signals reduce |
| $G_{\max} = R$ | Your maximum gain = quality of your information |
| SNR | Your signal is weak; you need many trades |
| Redundant filters | Don't help; only independent filters add value |
| Throughput | Quality × Frequency = real performance |
