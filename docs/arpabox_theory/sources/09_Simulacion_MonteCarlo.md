# Monte Carlo Simulation for System Validation

> When closed-form formulas aren't enough, simulate 10,000 accounts and observe what happens.

---

## 1. What is Monte Carlo?

A simulation method that generates thousands of **possible random scenarios** for your trading system, allowing estimation of:
- Distribution of future returns
- Probability of drawdowns
- Performance percentiles (best case, worst case, average case)
- System robustness validation

**Core idea**: if your system has win rate $W$ and R:R $R$, simulate 10,000 sequences of (for example) 500 trades each, and observe the distribution of results.

---

## 2. Basic Algorithm

```
FOR each simulation s = 1..N_simulations:
    capital = initial_capital
    max_capital = capital
    max_drawdown = 0
    
    FOR each trade t = 1..N_trades:
        result = random(0, 1)
        
        IF result < win_rate:
            capital = capital + capital × f × R  // win
        ELSE:
            capital = capital - capital × f       // loss
        
        max_capital = max(max_capital, capital)
        current_drawdown = (max_capital - capital) / max_capital
        max_drawdown = max(max_drawdown, current_drawdown)
    
    STORE(final_capital[s], max_drawdown[s])

ANALYZE distributions of final_capital[] and max_drawdown[]
```

Where $f$ = risk fraction (e.g.: 0.01 for your 1% rule), $R$ = reward/risk ratio.

---

## 3. Metrics to Extract

### From the final capital distribution

| Percentile | Meaning |
|---|---|
| P5 | Reasonable worst case (only 5% will be worse) |
| P25 | Pessimistic case |
| P50 (median) | Typical case |
| P75 | Optimistic case |
| P95 | Reasonable best case |

### From the maximum drawdown distribution

| Metric | Use |
|---|---|
| Median MDD | Drawdown you'll expect "normally" |
| P95 MDD | Drawdown you must be prepared to endure |
| P99 MDD | Near worst-case scenario, for sizing reserve capital |

### Probability of ruin

$$P(\text{ruin}) = \frac{\text{Simulations with capital} < \text{threshold}}{\text{Total simulations}}$$

---

## 4. Important Variants

### 4.1 Monte Carlo with Resampling (Bootstrap)

Instead of generating random trades with fixed $W$ and $R$, **resample from your real trade history**:

```
FOR each simulation:
    FOR each trade:
        pick a random trade from real history
        apply its return to current capital
```

**Advantage**: captures the REAL distribution of your returns, including fat tails, outliers, and asymmetry that simple models don't capture.

**Requirement**: you need a history of at least ~100 trades for the resampling to be representative.

### 4.2 Monte Carlo with Autocorrelation (Block Bootstrap)

If you suspect your trades have serial correlation (streaks), resample **blocks** of consecutive trades instead of individual trades:

```
FOR each simulation:
    WHILE N_trades not filled:
        pick a block of k consecutive trades from history
        apply their returns to current capital
```

With $k = 5$ or $k = 10$, you capture streak patterns.

### 4.3 Parametric Stress Testing

Simulate with degraded parameters to see what happens if your system deteriorates:

| Scenario | $W$ | $R$ | $f$ |
|---|---|---|---|
| Real (estimate) | 0.55 | 2.0 | 0.01 |
| Degraded -10% | 0.50 | 1.8 | 0.01 |
| Degraded -20% | 0.44 | 1.6 | 0.01 |
| Worst case | 0.40 | 1.5 | 0.01 |

If the worst case still produces manageable drawdowns, your system is robust.

---

## 5. Example with ArpaBox Parameters

### Parameters

- Initial capital: $10,000
- Win rate: 55%
- R:R: 2:1 (win 2% when you win, lose 1% when you lose)
- Risk per trade: 1% of capital
- Trades per simulation: 500
- Number of simulations: 10,000

### Expected Results (approximate)

| Metric | Value |
|---|---|
| Median final capital | ~$14,500 (+45%) |
| Final capital P5 | ~$10,800 (+8%) |
| Final capital P95 | ~$20,000 (+100%) |
| Median MDD | ~6% |
| MDD P95 | ~12% |
| P(ruin < $5000) | < 0.01% |

### With Full Kelly ($f^* \approx 0.325$)

| Metric | Value |
|---|---|
| Median final capital | ~$50,000+ |
| Final capital P5 | ~$2,000 (-80%) |
| Median MDD | ~45% |
| MDD P95 | ~75% |
| P(ruin < $5000) | ~15% |

**The difference is brutal.** Full Kelly promises much more but the P5 is catastrophic. Your 1% rule is extremely safe.

---

## 6. Sensitivity Analysis

Run Monte Carlo varying one parameter at a time:

### Win rate sensitivity

```
WIN_RATES = [0.45, 0.50, 0.52, 0.55, 0.58, 0.60, 0.65]

For each W in WIN_RATES:
    Run 10,000 simulations
    Plot median and P5/P95 of final capital
```

This shows you: "if my real win rate is 50% instead of 55%, do I survive?"

### R:R sensitivity

```
RR_RATIOS = [1.0, 1.5, 1.8, 2.0, 2.5, 3.0]
```

### Risk per trade sensitivity

```
RISK_PCTS = [0.005, 0.01, 0.015, 0.02, 0.03, 0.05]
```

---

## 7. Equity Curves and Confidence Bands

Each simulation produces an **equity curve** (capital vs. time). With 10,000 curves, you can:

1. Plot the median as "expected curve"
2. Plot P10 and P90 as "confidence band"
3. If your real equity curve falls below P10 for a prolonged period, something has changed

### Regime Change Detection

If your real equity curve falls below the P5 of the Monte Carlo simulations, there is statistical evidence that:
- Your real win rate has dropped
- The R:R has changed
- Market conditions are different

**Action**: reduce risk and re-evaluate the system.

---

## 8. Walk-Forward Validation

Monte Carlo simulates statistical variance. Walk-forward simulates temporal change.

### Method

1. Divide your history into temporal blocks (e.g.: 6 months each)
2. For each block $i$:
   - Train (calculate $W$, $R$) on blocks $1, \ldots, i-1$
   - Simulate Monte Carlo with those parameters
   - Compare with the real results of block $i$
3. If the real results consistently fall within the Monte Carlo bands, the system is stable

---

## 9. Pseudocode for Implementation

```python
import numpy as np

def monte_carlo_trading(
    initial_capital: float,
    win_rate: float,
    reward_risk: float,  
    risk_pct: float,     # fraction of capital per trade
    n_trades: int,
    n_simulations: int
) -> dict:
    
    results = {
        'final_capital': np.zeros(n_simulations),
        'max_drawdown': np.zeros(n_simulations),
        'max_losing_streak': np.zeros(n_simulations)
    }
    
    for s in range(n_simulations):
        capital = initial_capital
        peak = capital
        max_dd = 0
        streak = 0
        max_streak = 0
        
        for t in range(n_trades):
            if np.random.random() < win_rate:
                capital *= (1 + risk_pct * reward_risk)
                streak = 0
            else:
                capital *= (1 - risk_pct)
                streak += 1
                max_streak = max(max_streak, streak)
            
            peak = max(peak, capital)
            dd = (peak - capital) / peak
            max_dd = max(max_dd, dd)
        
        results['final_capital'][s] = capital
        results['max_drawdown'][s] = max_dd
        results['max_losing_streak'][s] = max_streak
    
    return {
        'median_capital': np.median(results['final_capital']),
        'capital_p5': np.percentile(results['final_capital'], 5),
        'capital_p95': np.percentile(results['final_capital'], 95),
        'median_mdd': np.median(results['max_drawdown']),
        'mdd_p95': np.percentile(results['max_drawdown'], 95),
        'ruin_prob': np.mean(results['final_capital'] < initial_capital * 0.5),
        'median_max_streak': np.median(results['max_losing_streak']),
        'max_streak_p95': np.percentile(results['max_losing_streak'], 95),
    }
```

---

## 10. When NOT to Trust Monte Carlo

1. **Non-independent trades**: if there's strong autocorrelation, the simple model underestimates drawdowns
2. **Regime change**: Monte Carlo assumes stationarity (constant parameters). If the market changes, the results don't apply
3. **Fat tails**: the simple binary model doesn't capture black swans. Use bootstrap from real trades
4. **Parameter overfitting**: if the parameters ($W$, $R$) come from optimized data, Monte Carlo will validate a fantasy

**Golden rule**: Monte Carlo is only as good as your inputs. Garbage in, garbage out.

---

## 11. Decision Summary

| Question | Monte Carlo Tool |
|---|---|
| Do I survive 500 trades with these parameters? | Basic simulation, look at capital P5 |
| Do my real drawdowns fit what's expected? | Compare your real DD vs. P10-P90 band |
| What if my win rate drops 10%? | Parametric stress test |
| Are my recent results noise or deterioration? | Walk-forward + confidence bands |
| How much can I increase risk? | Sensitivity to risk_pct, look at MDD P95 |
