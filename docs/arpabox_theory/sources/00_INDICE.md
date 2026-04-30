# Sources — Mathematical and Probabilistic Knowledge Index

> Knowledge base for the ArpaBox system.  
> Each document is self-contained and independently referenceable.

---

## Documents

### Kelly Fundamentals

| # | File | Content |
|---|---|---|
| 01 | [01_Kelly_Criterion.md](01_Kelly_Criterion.md) | Full derivation of the Kelly Criterion: biased coin, loaded dice, edge/odds formula, Shannon connection, Haghani experiment. Source: Stanford (Ben Lynn). |
| 02 | [02_Kelly_Aplicado_Trading.md](02_Kelly_Aplicado_Trading.md) | Kelly adapted to trading: Win/Loss formula, Fractional Kelly, continuous Kelly (Merton), estimation error, fragmented Kelly, multi-asset Kelly, connection to the 1% rule. |

### Theoretical Foundations

| # | File | Content |
|---|---|---|
| 03 | [03_Utilidad_Logaritmica_Bernoulli.md](03_Utilidad_Logaritmica_Bernoulli.md) | Bernoulli utility (1738): St. Petersburg paradox, log-wealth, Jensen, geometric vs arithmetic mean, Shannon's Demon, diversification, insurance. |
| 04 | [04_Expected_Value_Edge.md](04_Expected_Value_Edge.md) | Expected value, edge, expectancy, profit factor, law of large numbers, compound edge, edge decay. |
| 07 | [07_Teoria_Informacion_Trading.md](07_Teoria_Informacion_Trading.md) | Shannon and trading: entropy, mutual information, G=R, signal vs noise, channel capacity, filters as entropy reducers. |

### Risk and Variance

| # | File | Content |
|---|---|---|
| 05 | [05_Risk_of_Ruin_Drawdowns.md](05_Risk_of_Ruin_Drawdowns.md) | Probability of ruin, drawdowns, losing streaks, non-linear recovery, MAE/MFE, Calmar/Sharpe/Sortino ratios. |
| 06 | [06_Varianza_Volatilidad_Distribuciones.md](06_Varianza_Volatilidad_Distribuciones.md) | Variance, standard deviation, ATR, distributions (normal, log-normal, fat tails, Pareto), autocorrelation. |
| 12 | [12_Desigualdades_Cotas_Probabilisticas.md](12_Desigualdades_Cotas_Probabilisticas.md) | Markov, Chebyshev, Chernoff, Hoeffding, Jensen, AM-GM, CLT, variance drag. |

### Models and Simulation

| # | File | Content |
|---|---|---|
| 09 | [09_Simulacion_MonteCarlo.md](09_Simulacion_MonteCarlo.md) | Monte Carlo simulation: algorithm, bootstrap, stress testing, equity curves, walk-forward, Python pseudocode. |
| 11 | [11_Procesos_Estocasticos_Random_Walks.md](11_Procesos_Estocasticos_Random_Walks.md) | Random walks, martingales, Markov, Brownian, GARCH, mean reversion vs momentum, first passage time. |

### Human Factor and Updating

| # | File | Content |
|---|---|---|
| 08 | [08_Sesgos_Cognitivos_Probabilisticos.md](08_Sesgos_Cognitivos_Probabilisticos.md) | Gambler's fallacy, overconfidence, confirmation bias, loss aversion, sunk cost, anchoring, Dunning-Kruger. |
| 10 | [10_Pensamiento_Bayesiano.md](10_Pensamiento_Bayesiano.md) | Bayes' theorem, Beta distribution, prior/posterior, regime change detection, Bayesian Kelly, Laplace's rule. |

### Synthesis

| # | File | Content |
|---|---|---|
| 13 | [13_Formalizacion_Matematica_ArpaBox.md](13_Formalizacion_Matematica_ArpaBox.md) | The entire ArpaBox system in formal notation: entry conditions, conditional probability, fragmented Kelly, equity curve model, growth conditions. |

---

## Key Concepts by Topic

### If you need to know how much to risk
→ 01_Kelly, 02_Kelly_Aplicado, 13_Formalizacion

### If you need to validate your system works
→ 04_Expected_Value, 09_MonteCarlo, 10_Bayesiano

### If you're in a drawdown and doubt
→ 05_Risk_of_Ruin, 08_Sesgos_Cognitivos

### If you want to understand why the system works
→ 03_Bernoulli, 07_Teoria_Informacion, 11_Procesos_Estocasticos

### If you want theoretical bounds ("what's the worst that can happen?")
→ 12_Desigualdades, 05_Risk_of_Ruin

---

## Main Sources

- Ben Lynn, Stanford: [Kelly Criterion](https://theory.stanford.edu/~blynn/pr/kelly.html), [Utility](https://theory.stanford.edu/~blynn/pr/utility.html)
- John Larry Kelly Jr. (1956): *A New Interpretation of Information Rate*
- Daniel Bernoulli (1738): *Specimen Theoriae Novae de Mensura Sortis*
- Claude Shannon (1948): *A Mathematical Theory of Communication*
- Haghani & Dewey (2016): *Rational Decision-Making Under Uncertainty*
- William Poundstone: *Fortune's Formula*
- Haghani & White: *The Missing Billionaires*
- Kahneman & Tversky: Prospect Theory
- Benoît Mandelbrot: *The (Mis)behavior of Markets*
