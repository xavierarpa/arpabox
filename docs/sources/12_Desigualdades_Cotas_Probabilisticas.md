# Fundamental Inequalities and Probabilistic Bounds

> The tools that tell you "even in the worst case, this is the maximum that can happen".

---

## 1. Markov's Inequality

For a random variable $X \geq 0$:

$$P(X \geq a) \leq \frac{E[X]}{a}$$

**Use**: crude upper bound when you only know the mean.

**Example**: if the mean drawdown is 5%, what's the probability of drawdown > 25%?

$$P(\text{DD} \geq 25\%) \leq \frac{5\%}{25\%} = 20\%$$

Loose bound but useful when you have no more information.

---

## 2. Chebyshev's Inequality

For any random variable with mean $\mu$ and variance $\sigma^2$:

$$P(|X - \mu| \geq k\sigma) \leq \frac{1}{k^2}$$

| $k$ (deviations) | Chebyshev Bound | Normal Bound (reference) |
|---|---|---|
| 1 | 100% (trivial) | 31.7% |
| 2 | 25% | 4.6% |
| 3 | 11.1% | 0.27% |
| 4 | 6.25% | 0.006% |
| 5 | 4% | 0.00006% |

**Use**: when you DON'T know if the distribution is normal, Chebyshev gives a bound that always works.

**For trading**: if your mean return per trade is $\mu = +65$ and $\sigma = 149$, the probability of a trade that loses more than $3\sigma = 447$ is $\leq 11\%$ (and probably much less).

---

## 3. Chernoff Bound

For the sum of independent Bernoulli random variables $X_1, \ldots, X_n$ with $P(X_i = 1) = p$, and $S_n = \sum X_i$:

$$P(S_n \geq (1+\delta) np) \leq \left(\frac{e^\delta}{(1+\delta)^{(1+\delta)}}\right)^{np}$$

$$P(S_n \leq (1-\delta) np) \leq e^{-np\delta^2/2}$$

**Use**: exponentially tighter bounds than Chebyshev for sums of Bernoullis (like counting winning trades).

### Example: probability of extreme losing streak

If $W = 0.55$ and you make 100 trades, what's the probability of having ≤ 40 winners ($\delta = 0.273$)?

$$P(S_{100} \leq 40) \leq e^{-55 \times 0.273^2 / 2} = e^{-2.05} \approx 0.13$$

Bound: ~13%. The real probability is ~1.5%. The bound is conservative but tighter than Chebyshev.

---

## 4. Jensen's Inequality

For a **concave** function $\phi$ (like $\log$):

$$\phi(E[X]) \geq E[\phi(X)]$$

**This is THE fundamental result behind Kelly and Bernoulli.**

Direct applications:

### 4.1 Log of the mean > mean of the log

$$\log E[V_n] \geq E[\log V_n]$$

The "average" (arithmetic) return always overestimates the real (geometric) return. The difference is proportional to variance:

$$E[\log V] \approx \log E[V] - \frac{\sigma^2}{2E[V]^2}$$

This is the **variance drag**: variance reduces geometric growth.

### 4.2 Diversification always helps

$$\log\left(\frac{1}{n}\sum_i X_i\right) \geq \frac{1}{n}\sum_i \log X_i$$

The log-wealth of a diversified portfolio is always greater than the average of individual log-wealths (for the same distribution).

---

## 5. AM-GM Inequality

$$\frac{x_1 + x_2 + \cdots + x_n}{n} \geq \sqrt[n]{x_1 \cdot x_2 \cdots x_n}$$

With equality only when all $x_i$ are equal.

**Application**: the arithmetic mean of returns always overestimates the geometric mean. The difference grows with variance.

If your annual returns are +50% and -30%:
- Arithmetic mean: $(50 + (-30))/2 = +10\%$
- Geometric mean: $\sqrt{1.5 \times 0.7} - 1 = \sqrt{1.05} - 1 = +2.5\%$

**The real return is 2.5%, not 10%.** This is the AM-GM inequality in action.

### Formal Variance Drag

$$R_{\text{geometric}} \approx R_{\text{arithmetic}} - \frac{\sigma^2}{2}$$

With $R_{\text{arith}} = 10\%$ and $\sigma = 30\%$:

$$R_{\text{geom}} \approx 10\% - \frac{0.09}{2} = 10\% - 4.5\% = 5.5\%$$

**Volatility destroys compound returns.** That's why reducing variance (fractional Kelly, diversification) is so important.

---

## 6. Central Limit Theorem

For independent and identically distributed variables $X_1, \ldots, X_n$ with mean $\mu$ and variance $\sigma^2$:

$$\frac{\bar{X}_n - \mu}{\sigma/\sqrt{n}} \xrightarrow{d} \mathcal{N}(0, 1)$$

**Importance**: regardless of the distribution of individual trades (they can be binary, fat-tailed, etc.), the **mean** of enough trades converges to a normal.

### How many is "enough"?

Depends on the shape of the distribution:
- Normal → already works with $n = 1$
- Binomial → works well with $n \geq 30$
- Fat tails → may require $n \geq 100-1000$

For your binary system (win or lose), $n \geq 30$ is sufficient for the sampling mean distribution to be approximately normal.

---

## 7. Doob's Inequality (Maximal Inequality)

For a supermartingale (equity curve with positive edge), the maximum drawdown is bounded:

$$P\left(\max_{1 \leq k \leq n} |M_k - M_0| \geq a\right) \leq \frac{E[(M_n - M_0)^2]}{a^2}$$

**Translation**: the probability of a large drawdown is bounded by the total variance divided by the square of the drawdown.

---

## 8. Hoeffding's Inequality

For bounded variables in $[a_i, b_i]$:

$$P(\bar{X} - E[\bar{X}] \geq t) \leq \exp\left(-\frac{2n^2t^2}{\sum_{i=1}^n (b_i - a_i)^2}\right)$$

**Use in trading**: if your returns per trade are bounded (SL and TP define limits), Hoeffding gives very tight bounds for the probability that your mean return deviates from EV.

### Example

Trades bounded between -1% (SL) and +2% (TP), $n = 200$ trades:

$$P(\bar{X} - E[\bar{X}] \geq 0.5\%) \leq \exp\left(-\frac{2 \times 200^2 \times 0.005^2}{200 \times 0.03^2}\right) = \exp\left(-\frac{2}{0.18}\right) = e^{-11.1} \approx 0.000015$$

Negligible probability that the mean deviates more than 0.5% from EV in 200 trades.

---

## 9. Applicability Summary Table

| Inequality | Requires | Bound Strength | Main Use |
|---|---|---|---|
| Markov | $X \geq 0$, mean | Very loose ($1/a$) | Quick crude bound |
| Chebyshev | Mean and variance | Loose ($1/k^2$) | When you don't know the distribution |
| Chernoff | Independence | Exponential | Counting winning/losing trades |
| Hoeffding | Independence + boundedness | Exponential | Returns with defined SL/TP |
| Jensen | Concavity of $f$ | Exact (direction) | Log-wealth, variance drag |
| AM-GM | $x_i > 0$ | Exact (direction) | Geometric vs arithmetic mean |
| CLT | Independence + finite variance | Asymptotic | Distribution of mean return |

---

## 10. Quick Decision Guide

**Which inequality do I use?**

- Only know the mean → **Markov** (crudest bound but always valid)
- Know mean and variance → **Chebyshev** (works with any distribution)
- Independent trades with bounded SL/TP → **Hoeffding** (exponentially tighter)
- Counting winning vs. losing trades → **Chernoff** (most useful in practice)
- Want to understand why geometric mean < arithmetic → **Jensen / AM-GM**
- Want to know how many trades needed for convergence → **CLT**

In ArpaBox's real operations, the most relevant are Chernoff (for bounding losing streaks), Jensen (for understanding variance drag), and CLT (for knowing when your statistics are reliable).
