# Cognitive Biases and Probabilistic Traps in Trading

> Your brain was not designed to think in probabilities. Knowing the system's bugs is the first step to compensating for them.

---

## 1. Gambler's Fallacy

**Error**: *"I've had 5 losses in a row, so the next one has to be a winner."*

**Reality**: If trades are independent, the probability of the next trade does NOT depend on previous ones.

With 55% win rate, after 5 losses:
$$P(\text{win the 6th}) = 0.55$$

Not 0.99, not 0.80. It's still 0.55. Trades have no memory.

**Trap**: After a losing streak, the temptation is to increase size ("to recover faster"). This is exactly the opposite of what Kelly prescribes: the optimal fraction doesn't change based on recent history.

---

## 2. Hot Hand Fallacy

**Error**: *"I've had 5 winning trades, I'm on a streak, I'm going big."*

**Reality**: Same argument. If the system is stochastic, streaks are statistically inevitable and are not predictive.

**Important nuance**: in some systems there may be autocorrelation (market momentum). But your ArpaBox system generates independent signals (each box is a new setup). Don't confuse price momentum with your system's "streak".

---

## 3. Overconfidence Bias

**Error**: *"I've backtested 50 trades and have 70% win rate. I'm raising risk to 5%."*

**Reality**: With 50 trades, the 95% confidence interval for an observed 70% win rate is:

$$\hat{p} \pm z \sqrt{\frac{\hat{p}(1-\hat{p})}{n}} = 0.70 \pm 1.96\sqrt{\frac{0.21}{50}} = 0.70 \pm 0.127$$

That is, your real win rate could be anywhere from **57% to 83%**. And if it's 57%, your optimal Kelly is radically different from 70%.

| Trades | 95% CI width |
|---|---|
| 30 | ±17% |
| 100 | ±10% |
| 300 | ±6% |
| 1000 | ±3% |

**Cure**: never increase risk until you have at least 300 trades validating your statistics.

---

## 4. Survivorship Bias

**Error**: *"This indicator works, look at these winning trades."*

**Reality**: you're only seeing the trades where it worked. The ones that didn't have already been forgotten.

**In backtesting**: survivorship bias is devastating. If you test 100 parameter configurations and pick the best, you've found the one that best fit the **past**, not the future. This is called **overfitting** or **data snooping**.

**Cure**: split your data into train/test. Train on the oldest 60% and validate on the remaining 40% without touching parameters.

---

## 5. Confirmation Bias

**Error**: *"Price is near 50%, it's surely going to bounce."* (You ignore signals that the structure is broken.)

**Reality**: you actively seek evidence that confirms your idea and dismiss what contradicts it.

**In ArpaBox**: the system checklist exists precisely to combat this. Conditions are binary (yes/no), not interpretive. If a condition fails, you don't trade — regardless of "how good the setup looks".

**Cure**: before entering, argue the opposite position for 5 seconds. If you can't, your analysis is weak.

---

## 6. Recency Bias

**Error**: *"The last 5 trades were losers, the system doesn't work."*

**Reality**: 5 trades are statistical noise. With 55% win rate, the probability of 5 consecutive losses is $0.45^5 = 1.8\%$. In 200 trades, the probability of it happening at least once is ~34%. That is, **one-third of the time you'll see 5 consecutive losses in a 200-trade sample**.

**Cure**: define in advance how many trades constitute a significant sample (minimum 100) and don't evaluate the system until you get there.

---

## 7. Loss Aversion

Kahneman and Tversky demonstrated that **a loss hurts ~2.5x more than an equivalent gain**:

$$U(\text{losing } x) \approx -2.5 \times U(\text{gaining } x)$$

**Consequence in trading**:
- You cut winners too early (to "secure" the gain)
- You let losers run too long (to "avoid materializing" the loss)

This is exactly the opposite of a good system. ArpaBox combats this with:
- Mechanical SL (the loss is closed automatically)
- Pro-trend management (you let the winner run)

**But the bias attacks when you manually move the SL, or close before TP "because it's enough already".**

---

## 8. Sunk Cost Fallacy

**Error**: *"I've already lost 3% on this pair today, I need to recover it on the same pair."*

**Reality**: the market owes you nothing. The lost money no longer exists. Every new trade is independent.

**Cure**: never trade to "recover". Trade because the setup exists.

---

## 9. Anchoring Bias

**Error**: *"EUR/USD was at 1.1200 a month ago, so 1.1000 is cheap."*

**Reality**: past price has no intrinsic relationship with future price. "Cheap" or "expensive" don't exist in forex without a fundamental value model, which your system doesn't use.

**Your system avoids this**: the box and MA500 are relative to recent price, not arbitrary historical levels.

---

## 10. Hindsight Bias

**Error**: *"Obviously it was going to break there, it was so clear."*

**Reality**: after the fact, everything seems obvious. But at the time of the decision, the information was ambiguous.

**Cure**: keep a trading journal with screenshots BEFORE the trade resolves. Review them weeks later and you'll see how many "clear signals" weren't that clear.

---

## 11. Regression to the Mean

**Concept**: after an extreme result, the next one tends to be closer to the mean. Not because of a magical force, but due to pure statistics.

**Trap**: confusing regression to the mean with trend.
- "It's gone up a lot, it has to come down" ← could be regression to the mean, or could be a new trend
- "My drawdown is large, it has to end" ← probably yes if your system has edge, but not by magic

**Your system handles this correctly**: MA500 separates the trend from temporary extreme movements. Within the trend, you wait for regression to the mean (retracement to 50% of the box). Against the trend, you don't trade (you don't bet against the trend expecting regression).

---

## 12. Dunning-Kruger Effect in Trading

| Phase | Experience | Confidence | Performance |
|---|---|---|---|
| Unconsciousness | 0-50 trades | Very high | Random |
| Reality | 50-200 trades | Low | Negative |
| Learning | 200-500 trades | Moderate | Breakeven |
| Competence | 500+ trades | Calibrated | Consistent positive |

Most traders quit in phase 2-3 because the Dunning-Kruger curve is painful. **Surviving the first 300 trades with low risk is objective #1.**

---

## 13. Summary: System as Protection Against Yourself

| Bias | How ArpaBox neutralizes it |
|---|---|
| Gambler's fallacy | Fixed fraction (1%), no emotional adjustments |
| Overconfidence | Mechanical binary checklist |
| Confirmation bias | Explicit no-trade conditions |
| Loss aversion | Mechanical SL, automatic BE |
| Sunk cost | Each trade is independent, max 3/day |
| Recency bias | Evaluation only in samples > 100 trades |
| Hindsight | Journal with pre-resolution screenshots |

**The system is not just a market strategy. It's a strategy against your own brain.**
