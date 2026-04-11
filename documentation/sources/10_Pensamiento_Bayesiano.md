# Bayesian Thinking in Trading

> How to update your beliefs with new evidence, instead of clinging to your first impression.

---

## 1. Bayes' Theorem

$$P(H|E) = \frac{P(E|H) \cdot P(H)}{P(E)}$$

Where:
- $P(H)$ = **prior** — your initial belief about the hypothesis
- $P(E|H)$ = **likelihood** — probability of the evidence given the hypothesis is true
- $P(E)$ = **marginal evidence** — total probability of the evidence
- $P(H|E)$ = **posterior** — your updated belief

**In words**: new belief = (old belief × likelihood of the evidence) / normalization.

---

## 2. Bayes Applied to Trading

### 2.1 Does my system work?

**Hypothesis**: $H$ = "my system has real edge (W > 0.5)".

**Prior**: before trading, what probability do you assign? Be honest. Most systems don't work. A reasonable prior: $P(H) = 0.3$ (30%).

**Evidence**: after 50 trades, you observe 30 winners (60%).

**Likelihood**:
- If $H$ is true (say W = 0.55): $P(\text{30/50} | W=0.55) \approx 0.068$
- If $H$ is false (W = 0.50): $P(\text{30/50} | W=0.50) \approx 0.042$

**Posterior**:

$$P(H|E) = \frac{0.068 \times 0.3}{0.068 \times 0.3 + 0.042 \times 0.7} = \frac{0.0204}{0.0204 + 0.0294} = 0.41$$

From 30% to 41%. **50 trades with 60% win rate barely move the needle.** You need more data.

### After 200 trades with 55% win rate (110 winners):

- $P(110/200 | W=0.55) \approx 0.056$
- $P(110/200 | W=0.50) \approx 0.006$

$$P(H|E) = \frac{0.056 \times 0.3}{0.056 \times 0.3 + 0.006 \times 0.7} = \frac{0.0168}{0.0168 + 0.0042} = 0.80$$

Now yes: 80% confidence. **200 trades with consistent results are strong evidence.**

---

## 3. Continuous Parameter Updating

### Beta Distribution for Win Rate

If you model your win rate as a random variable, the conjugate distribution is the **Beta**:

$$W \sim \text{Beta}(\alpha, \beta)$$

Where $\alpha$ = wins + 1, $\beta$ = losses + 1.

**Prior**: without data, $\text{Beta}(1, 1)$ = uniform distribution (any win rate is equally likely).

**Update**: after $w$ wins and $l$ losses:

$$W | \text{data} \sim \text{Beta}(1 + w, 1 + l)$$

**Useful properties**:
- Mean: $\frac{\alpha}{\alpha + \beta} = \frac{1 + w}{2 + w + l}$
- Variance: $\frac{\alpha\beta}{(\alpha+\beta)^2(\alpha+\beta+1)}$
- 95% CI: can be calculated with the Beta inverse function

### Visual Example

| Trades | W:L | Posterior Mean | 95% CI | Confidence |
|---|---|---|---|---|
| 0 | 0:0 | 50% | [2.5%, 97.5%] | None |
| 20 | 12:8 | 57% | [35%, 77%] | Low |
| 50 | 28:22 | 55% | [41%, 69%] | Moderate |
| 100 | 56:44 | 55% | [45%, 65%] | Good |
| 200 | 112:88 | 55% | [48%, 62%] | High |
| 500 | 277:223 | 55% | [51%, 59%] | Very high |

**The posterior distribution narrows with more data.** This tells you how much confidence you can have in your estimate.

---

## 4. Informative vs. Non-Informative Prior

### Non-informative prior

$\text{Beta}(1, 1)$: "I don't know anything, any win rate is possible".

### Weak informative prior

$\text{Beta}(5, 5)$: "I expect something close to 50%, with uncertainty". Equivalent to 10 "virtual" trades of prior experience.

### Strong informative prior

$\text{Beta}(55, 45)$: "I believe the win rate is around 55%". Equivalent to 100 prior trades.

**When to use informative priors?**
- If your backtesting is extensive and reliable, use it as a prior
- If you switch to a new market, use a weak prior
- If you have no data, use a non-informative prior

**Caution**: a very strong prior makes you ignore new evidence. If your prior says 55% based on backtest, but in live you have 100 trades with 42%, the posterior will be ~48%. Listen to the data.

---

## 5. Bayes for Regime Change Detection

### Model: has my win rate changed?

**Two hypotheses**:
- $H_0$: the win rate is still $W_0$ (no change)
- $H_1$: the win rate has changed to $W_1$ (deterioration)

**Bayes Factor**:

$$BF = \frac{P(\text{data} | H_1)}{P(\text{data} | H_0)}$$

| $BF$ | Evidence |
|---|---|
| < 1 | Favoring $H_0$ (hasn't changed) |
| 1 – 3 | Anecdotal |
| 3 – 10 | Moderate in favor of change |
| 10 – 30 | Strong |
| > 30 | Very strong, almost certain it changed |

### Practical Implementation

Compare your last 50 trades with the expected:

```
w_recent = wins in last 50 trades
w_expected = 50 × W_estimated

If w_recent < w_expected - 2σ:
    BF probably > 10
    → Reduce risk, re-evaluate
```

---

## 6. Bayesian Kelly

Combines Bayesian uncertainty with Kelly. Instead of using a fixed point $W$, integrate over the posterior distribution of $W$:

$$f_{\text{Bayes}}^* = \arg\max_f \int G(f, W) \cdot p(W|\text{data}) \, dW$$

Where $G(f, W) = W \log(1 + fR) + (1-W)\log(1-f)$.

**Effect**: Bayesian Kelly is always **lower** than the classical Kelly calculated with the posterior mean, because it incorporates the additional uncertainty. It's like an automatic fractional Kelly.

### Practical Approximation

$$f_{\text{Bayes}}^* \approx f^*(\hat{W}) - \frac{\sigma_W^2}{2} \cdot f''(\hat{W})$$

Where $\hat{W}$ is the posterior mean and $\sigma_W^2$ is the posterior variance.

**The Bayesian correction reduces Kelly when you have little certainty.** With 20 trades, the reduction can be 30-50% compared to naive Kelly. With 500 trades, the reduction is < 5%.

---

## 7. Odds Ratio and Pre-Test/Post-Test Probabilities

### For evaluating trading signals

Before any signal: $P(\text{winning trade}) = W_0$ (market prior).

After observing a signal (e.g.: rejection at 50%):

$$\text{Posterior Odds} = \text{Prior Odds} \times \text{Likelihood Ratio}$$

Where:

$$LR = \frac{P(\text{signal} | \text{winner})}{P(\text{signal} | \text{loser})}$$

**If a signal appears in both winners and losers with the same frequency, $LR = 1$ and the signal provides no information.** Only signals with $LR \neq 1$ improve your prediction.

---

## 8. Posterior Predictive Probability

After $w$ wins and $l$ losses, the probability that the **next** trade is a winner:

$$P(\text{next is winner} | \text{data}) = \frac{w + 1}{w + l + 2}$$

This is **Laplace's rule of succession**. Note that:
- With 0 trades: $P = 1/2$ (maximum uncertainty)
- Converges to $w/(w+l)$ with many trades
- With few trades, it's "regularized" toward 0.5

---

## 9. Summary for Operations

| Concept | Application |
|---|---|
| Prior | Your initial belief about the system's win rate |
| Update | With each trade, your estimate refines |
| Bayesian CI | How much confidence you have in your numbers |
| Bayesian Kelly | Kelly automatically adjusted for uncertainty |
| Bayes Factor | Early detection of system deterioration |
| Laplace's Rule | Conservative win rate estimate with few data |

**Key principle**: the less data you have, the more conservative you must be. Bayes quantifies exactly how much.
