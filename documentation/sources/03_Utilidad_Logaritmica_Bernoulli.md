# Bernoulli's Logarithmic Utility

> Source: Ben Lynn, Stanford — [Daniel Bernoulli's Utility](https://theory.stanford.edu/~blynn/pr/utility.html)
> Original paper: Daniel Bernoulli (1738), *Specimen Theoriae Novae de Mensura Sortis*

---

## 1. The Problem: The St. Petersburg Paradox

Game: flip a coin until you get heads. If heads appears on flip $n$, you collect $2^n$ dollars.

Expected value:

$$E = \frac{1}{2} \cdot 1 + \frac{1}{4} \cdot 2 + \frac{1}{8} \cdot 4 + \cdots = \frac{1}{2} + \frac{1}{2} + \frac{1}{2} + \cdots = \infty$$

According to EV, you should pay **any amount** to play. But nobody would pay more than ~$20.

The real resolution is simple: **in reality, rewards are finite**. The largest lottery jackpot in the US was ~$2 billion ($< 2^{31}$). If we cap at flip 32, the EV = $16.50.

---

## 2. Bernoulli's Real Contribution: Log Wealth

What Bernoulli truly contributed was not solving the paradox (he didn't). His contribution was defining how to measure the power of money.

### Bernoulli's Two Axioms (Section 10)

Given a small increment of wealth:

1. **The increment of utility is proportional to the increment of wealth.**
2. **The increment of utility is inversely proportional to current wealth.**

Mathematically:

$$dy = k \frac{dx}{x}$$

Integrating:

$$y = k \ln x + c$$

Choosing $k = 1$, $c = 0$:

$$\boxed{u(x) = \ln x}$$

**Utility is the logarithm of wealth.**

### Why Inversely Proportional?

Bernoulli illustrates this with a currency argument: if Alice has 1 million AUD and Bob has 1 million GBP, and 1 GBP = 2 AUD, then:
- If Alice receives 1 GBP, her utility increment is double Bob's upon receiving 1 GBP
- Alice has half the wealth of Bob (in GBP)
- Generalizing: utility increment ∝ 1/current wealth

**Personal experience**: the author notes that over time, what he considered "pocket change" kept increasing as his wealth grew. A $5 coupon mattered less. Bernoulli predicted this mathematically.

---

## 3. Practical Implications

### 3.1 Double or Nothing: Bad Deal

You have 100 ducats. Do you bet 50 on a fair coin flip?

$$E[\ln V] = \frac{\ln 50 + \ln 150}{2} = \ln \sqrt{50 \times 150} = \ln 86.6$$

It's like **losing** ~13 ducats without doing anything. A fair bet is a **loss** in logarithmic utility.

How much do you need to win for double-or-nothing to be acceptable?

$$\frac{\ln(x/2) + \ln(2x)}{2} = \ln x$$

Answer: you must win **double** (not just recover) to compensate the risk of losing half.

**For a true "risk neutral" (according to Bernoulli): double-or-half, NOT double-or-nothing.**

### 3.2 Optimal Bet in Double-or-Half

Starting with 100 ducats, maximize:

$$\frac{\ln(100 - x/2) + \ln(100 + x)}{2}$$

Result: $x = 50$. Risk half, expect a 50% gain, risk a 25% chance of ruin.

### 3.3 Don't Put All Your Eggs in One Basket

You have 4000 safe eggs and 8000 to transport. Each basket has a 10% catastrophic failure rate.

- EV = $4000 + 0.9 \times 8000 = 11200$ eggs (regardless of number of baskets)
- 1 basket: utility equivalent to 10751 eggs
- 2 baskets: utility equivalent to 11034 eggs
- $n \to \infty$ baskets: utility → 11200 (but never reaches it)

**Diversifying always improves logarithmic utility, even when EV is identical.** This is the AM-GM inequality in action.

### 3.4 Insurance: When to Buy

Ship with merchandise worth 10000 rubles, 5% probability of shipwreck. Insurance: 800 rubles.

- Without insurance: $0.95 \ln(x + 10000) + 0.05 \ln x$
- With insurance: $\ln(x + 9200)$

Insurance is worth it if your current wealth $x < 5043$. If you're richer, you can self-insure.

**Conclusion**: the poor should buy insurance, the rich should not. This is a direct consequence of logarithmic utility.

---

## 4. Jensen's Inequality and the Concavity of Log

The function $\ln$ is **concave**. By Jensen's inequality:

$$E[\ln X] \leq \ln E[X]$$

**The log of the expected value is always greater than the expected value of the log.**

This explains why:
- Betting on a fair game (EV = 0) always **reduces** expected utility
- Diversifying always **improves** expected utility
- Geometric growth is always less than arithmetic growth

### Direct Application to Trading

If your system has positive EV but high variance, Jensen's inequality tells you that your **real growth** will be less than what EV promises. With sufficiently high variance, you can have positive EV and still lose money in the long run.

---

## 5. Geometric Mean vs. Arithmetic Mean

Two people: Smith has $1, Jones has $10000.

- Arithmetic mean: $(1 + 10000)/2 = 5000.5$
- Geometric mean: $\sqrt{1 \times 10000} = 100$

$100$ is much more representative: it's equally hard to go from $1 to $100 as from $100 to $10000 (they need the same growth rate: 100×).

**In trading, always use the geometric mean to evaluate returns:**

$$\bar{R}_{\text{geom}} = \left(\prod_{i=1}^{n} (1 + r_i)\right)^{1/n} - 1$$

Where $r_i$ is the return of each trade. Not the arithmetic mean.

---

## 6. Shannon's Demon

Bernoulli's concept can be applied to portfolios. If an asset follows a "geometric random walk" (double-or-half), maintaining a fixed cash/asset ratio generates profits.

Suppose 50% cash, 50% asset that each period goes up 100% or down 50% with equal probability:

| Period | Asset | Cash | Total | Rebalance to 50/50 |
|---|---|---|---|---|
| 0 | 100 | 100 | 200 | - |
| 1 (up) | 200 | 100 | 300 | 150/150 |
| 2 (down) | 75 | 150 | 225 | 112.5/112.5 |

Without rebalancing: 200 → 200 (the asset double-and-half returns to the same place). With rebalancing: 200 → 225. **Free 12.5% gain** due to the concavity of log.

This is "Shannon's Demon" and is the mathematical justification for portfolio rebalancing.

---

## 7. History: From Bernoulli to Kelly

| Year | Event |
|---|---|
| 1738 | Bernoulli publishes on logarithmic utility |
| 1951 | Henry Latané applies log-wealth to stock portfolios |
| 1954 | Leonard Savage: "the log curve is the prototype of a utility function" |
| 1956 | John Larry Kelly Jr. publishes the Kelly Criterion |
| 1959 | Harry Markowitz dedicates a chapter to maximizing log-wealth |
| 1960s | Paul Samuelson attacks log-wealth (economist pushback) |
| 1998 | LTCM collapses (an insider had 80% of his wealth in the fund) |
| 2016 | Haghani & Dewey demonstrate that "experts" don't know how to size bets |

> **History shows a pattern**: every time log-wealth is ignored, catastrophes follow. LTCM, FTX, and thousands of individual traders have demonstrated the same lesson Bernoulli taught in 1738.

---

## 8. Connection with ArpaBox

Your system already implements Bernoulli's ideas implicitly:

| Bernoulli Principle | ArpaBox Implementation |
|---|---|
| Never bet everything (log of 0 = -∞) | SL at 1% of capital |
| Diversifying reduces risk without reducing EV | Fragmented entries (0.5/0.618/0.764) |
| Marginal utility decreases | No more than 3 trades per day |
| More information = better decision | MA500 filter + liquidity session hours |
| Rebalancing improves returns | Moving SL to breakeven (implicit rebalancing) |

> Bernoulli's bottom line, written in 1738 and validated countless times since: **don't maximize the expected value of your wealth; maximize the expected value of the logarithm of your wealth.** The difference between both objectives is the difference between a trader who blows up and one who survives.
