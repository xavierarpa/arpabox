# Kelly Criterion — Fundamentals

> Main source: Ben Lynn, Stanford — [The Kelly Criterion](https://theory.stanford.edu/~blynn/pr/kelly.html)
> Original paper: John Larry Kelly Jr. (1956), *A New Interpretation of Information Rate*

---

## What is the Kelly Criterion?

The Kelly Criterion is a mathematical formula that determines the **optimal fraction of capital** to bet (or invest) on each opportunity to **maximize the geometric growth of capital over the long term**.

It does not maximize the expected gain of a single bet. It maximizes the **compound growth rate** across many bets.

---

## The intuition: why not bet everything

### Trivial case: sure coin

If a coin **always** lands heads, bet everything each time:

$$V_n = 2^n \cdot V_0$$

Your wealth doubles each round. Betting everything is optimal.

### Real case: biased coin

A coin lands heads with probability $q = 0.6$ and tails with $p = 0.4$. If you bet everything each time:

$$E[V_n] = (2q)^n \cdot V_0 = 1.2^n \cdot V_0$$

The expected value grows. But the expected **log-wealth** is:

$$E[\log V_n] = q^n (n \log 2 + \log V_0) + (1 - q^n) \log 0 = -\infty$$

**You almost surely go broke**, because a single loss destroys all capital. The expected value rises because an astronomically improbable scenario (winning ALL) dominates the mean. But the median and mode are $0$.

> Warren Buffett: *"To make money they didn't have and didn't need, they risked what they did have and did need. That is foolishness."*

---

## Formal derivation

### Gain definition (growth rate)

Kelly defines the **gain** as:

$$G = \lim_{n \to \infty} \frac{1}{n} \log_2 \frac{V_n}{V_0}$$

Where:
- $V_n$ = wealth after $n$ bets
- $V_0$ = initial wealth
- $\log_2$ = base-2 logarithm (so $G$ can be interpreted as growth percentage)

**Interpretation**: If $G = 0.42$, your wealth grows 42% per bet in the long run.

### Betting a constant fraction $f$

If you bet fraction $f$ of your wealth each round on an even bet (1:1):

$$V_n = (1 + f)^W (1 - f)^L \cdot V_0$$

Where $W$ = wins, $L$ = losses. The gain is:

$$G = \lim_{n \to \infty} \left( \frac{W}{n} \log_2(1 + f) + \frac{L}{n} \log_2(1 - f) \right)$$

By the Law of Large Numbers, $W/n \to q$ and $L/n \to p$, so **almost surely**:

$$G = q \log_2(1 + f) + p \log_2(1 - f)$$

### Maximization

We differentiate with respect to $f$ and set to zero:

$$\frac{dG}{df} = \frac{q}{(1+f) \ln 2} - \frac{p}{(1-f) \ln 2} = 0$$

$$q(1-f) = p(1+f)$$

$$q - qf = p + pf$$

$$f^* = q - p$$

**For the coin with $q = 0.6$, $p = 0.4$:**

$$f^* = 0.6 - 0.4 = 0.2$$

Bet **20% of capital** each time. The maximum gain is:

$$G_{\max} = 1 + p \log_2 p + q \log_2 q$$

For $p = 0.4$, $q = 0.6$: $G_{\max} \approx 0.029$ (2.9% per bet).

---

## General case: uneven odds

### Loaded dice (odds $b$:1)

If you win with probability $q$ and collect $b$ times your bet (odds of $b$:1):

$$G = q \log_2(1 + bf) + p \log_2(1 - f)$$

Maximizing:

$$f^* = \frac{bq - p}{b} = \frac{bq - (1 - q)}{b}$$

### Edge/Odds Formula

Kelly showed that the optimal fraction can be expressed elegantly:

$$\boxed{f^* = \frac{\text{edge}}{\text{odds}}}$$

Where:
- **Edge** = expected gain per unit bet = $bq - p$
- **Odds** = payout per unit bet if you win = $b$

### Example: loaded die

A die shows 6 with probability $q = 0.2$ (instead of $1/6$). Odds = 5:1.

- Edge = $5 \times 0.2 - 0.8 = 0.2$ (same as the biased coin)
- Odds = 5
- $f^* = 0.2 / 5 = 0.04$ → bet only **4% of capital**

**Same edge, higher risk → smaller fraction.** The intuition is perfect: the optimal fraction is proportional to the reward and inversely proportional to the risk.

---

## Fundamental properties of Kelly

| Property | Description |
|---|---|
| **Maximizes geometric growth** | Not the expected gain of a single bet |
| **Avoids ruin** | Never bets 100% if there's probability of losing |
| **Optimal in the long run** | With enough bets, outperforms any other constant strategy |
| **$f^* = 0$ if no edge** | If $q \leq p$ in an even bet, bets nothing |
| **$f^* = 1$ only if $q = 1$** | Only bets everything if victory is certain |
| **The $G$ curve is concave** | Betting more than Kelly reduces growth, betting double Kelly gives $G = 0$ |

---

## The Kelly paradox

From the classical "risk-neutral" definition (accept any bet with positive EV), you should bet all your capital on any bet with edge, no matter how small.

But if you do... **you almost surely go broke**.

This is more paradoxical than the St. Petersburg paradox. Kelly's framework rigorously justifies what common sense already knows: **don't risk everything you have, even if the odds are in your favor**.

---

## Quick reference table

| Scenario | $q$ | $p$ | Odds | Edge | $f^*$ | $G_{\max}$ |
|---|---|---|---|---|---|---|
| Coin 60/40 | 0.60 | 0.40 | 1:1 | 0.20 | 20.0% | 2.9% |
| Coin 55/45 | 0.55 | 0.45 | 1:1 | 0.10 | 10.0% | 0.72% |
| Coin 51/49 | 0.51 | 0.49 | 1:1 | 0.02 | 2.0% | 0.03% |
| Loaded die q=0.2 | 0.20 | 0.80 | 5:1 | 0.20 | 4.0% | 0.55% |
| Loaded die q=1/3 | 0.333 | 0.667 | 5:1 | 1.0 | 20.0% | ~11.9% |

---

## Relationship with Information Theory

Kelly discovered something profound: the maximum gain is exactly the **transmission rate** $R$ of a noisy binary Shannon channel that flips bits with probability $p$:

$$G_{\max} = R = 1 + p \log_2 p + q \log_2 q$$

This is also the **mutual information** between the input and output of the channel.

Shannon defined information with base-2 logarithms of probabilities for abstract reasons that had nothing to do with money, utility, or gambling. And yet, **it fits perfectly with these games**.

Kelly generalized this: for any betting system based on information received through a channel with transmission rate $R$:

$$G_{\max} = R$$

**The maximum possible gain is exactly the quality of your information.**

---

## The Haghani and Dewey experiment

Victor Haghani and Richard Dewey gave $25 to 61 professionals with quantitative/financial training. They simulated a coin with $q = 0.6$ and let them bet freely for 30 min (~300 flips). Maximum payout: $250.

With optimal Kelly, ~95% should have reached the maximum.

**Actual results:**
- Only **21%** reached $250
- **33%** lost money (worse than betting a fixed minimum amount)
- **28%** went completely broke

**Conclusion**: Even among "experts", most don't know how to size positions correctly. Finding favorable bets is useless if you don't know how much to bet.

> Source: Haghani & Dewey, *"Rational Decision-Making Under Uncertainty: Observed Betting Patterns on a Biased Coin"* (SSRN, 2016)
